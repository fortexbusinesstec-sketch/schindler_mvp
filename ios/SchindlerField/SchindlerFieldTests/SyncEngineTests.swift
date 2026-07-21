import Foundation
import SwiftData
import Testing
@testable import SchindlerField

@MainActor
struct SyncEngineTests {
  @Test func pullNowAppliesIncrementalCursorAndOrders() async throws {
    let env = try makeSyncEnv()
    env.http.stubPull(pullFixture(cursor: 5))

    #expect(try env.repo.syncCursor() == 0)

    try await env.sync.pullNow()

    #expect(try env.repo.syncCursor() == 5)
    #expect(try env.repo.activeOrders().count == 1)
    #expect(try env.repo.order(id: "o1") != nil)
    #expect(env.http.pullCallCount == 1)
    #expect(env.http.lastPullCursor == "0")
    #expect(env.sync.lastSyncAt != nil)
    #expect(env.sync.showsOfflineBanner == false)
  }

  @Test func pullNowRetriesOnceAfterUnauthorized() async throws {
    let env = try makeSyncEnv()
    env.http.pullUnauthorizedBeforeSuccess = true
    env.http.stubPull(pullFixture(cursor: 5))
    env.http.stubRefresh(sampleTokens(access: "access-2", refresh: "refresh-2", accessExpiresIn: 900))

    try await env.sync.pullNow()

    #expect(env.http.pullCallCount == 2)
    #expect(env.http.refreshCallCount == 1)
    #expect(env.keychain.accessToken == "access-2")
    #expect(try env.repo.syncCursor() == 5)
  }

  @Test func pullNowShowsOfflineBannerOnTransportFailure() async throws {
    let env = try makeSyncEnv()
    env.http.pullTransportError = true

    do {
      try await env.sync.pullNow()
      Issue.record("Expected transport failure")
    } catch let error as APIError {
      #expect(error == APIError.transport("offline"))
    }

    #expect(env.sync.showsOfflineBanner == true)
    #expect(try env.repo.syncCursor() == 0)
  }

  @Test func syncAllDrainsMutationsThenPullsSingleExecution() async throws {
    let env = try makeSyncEnv(backoff: .test)
    let store = ExecutionStore(context: env.context)
    let order = try insertSyncOrder(context: env.context)
    let task = LocalTask(
      id: "task1",
      workOrderId: order.id,
      title: "Inspect",
      responseType: "TEXT",
      required: true,
      optionsJSON: "[]",
      requiresPhoto: false,
      orderIndex: 0,
      templateVersion: 1,
      workOrder: order
    )
    env.context.insert(task)
    try env.context.save()

    // Airplane / offline: enqueue full execution without network.
    try store.enqueueStart(order: order, location: .justification("sin GPS"))
    try store.enqueueResponse(order: order, task: task, response: .string("ok"), notes: nil)
    try store.enqueueMaterial(
      order: order,
      componentId: nil,
      sapPartCode: nil,
      actionType: nil,
      description: "Cable",
      quantity: 1,
      unit: "u",
      observation: nil
    )
    // Signature mutation without upload pipeline (already confirmed remotely in this fake).
    try store.enqueueSaveSignature(
      order: order,
      uploadId: "sig-upload",
      signerName: "Ada",
      signerTitle: "Jefe"
    )
    let complete = try store.enqueueComplete(order: order)
    #expect(order.localExecutionStatus == LocalExecutionStatus.completedPendingSync.rawValue)

    env.http.pushAutoApply = true
    env.http.stubPull(pullFixture(cursor: 9, reviewStatus: "none", status: "completed"))

    try await env.sync.syncAll()

    // maxBatchSize=1 → one push per drained mutation (start, response, material, signature, complete)
    #expect(env.http.pushCallCount == 5)
    #expect(env.http.lastPushMutationIds.contains(complete.mutationId))
    #expect(complete.state == LocalMutationState.acked.rawValue)
    #expect(order.localExecutionStatus == LocalExecutionStatus.synced.rawValue)
    #expect(env.http.pullCallCount == 1)
    #expect(try env.repo.syncCursor() == 9)
  }

  @Test func syncAllUsesExponentialBackoffOnTransportThenSucceeds() async throws {
    let delays = DelayRecorder()
    let env = try makeSyncEnv(backoff: .test, sleeper: { ns in delays.record(ns) })
    let store = ExecutionStore(context: env.context)
    let order = try insertSyncOrder(context: env.context)
    try store.enqueueStart(order: order, location: .justification("offline"))

    env.http.pushTransportFailuresRemaining = 2
    env.http.pushAutoApply = true
    env.http.stubPull(pullFixture(cursor: 3))

    try await env.sync.syncAll()

    #expect(delays.values == [
      SyncBackoffPolicy.test.delayNanoseconds(forAttempt: 0),
      SyncBackoffPolicy.test.delayNanoseconds(forAttempt: 1),
    ])
    #expect(env.http.pushCallCount == 3)
    #expect(env.http.pullCallCount == 1)
    #expect(env.sync.showsOfflineBanner == false)
  }

  @Test func syncAllSetsConflictNoticeForPendingReview() async throws {
    let env = try makeSyncEnv(backoff: .test)
    env.http.stubPull(pullFixture(cursor: 4, reviewStatus: "pending"))

    try await env.sync.syncAll()

    let order = try #require(try env.repo.order(id: "o1"))
    #expect(OrderPresentation.needsAdministrativeReview(order))
    #expect(env.sync.conflictNotice == OrderPresentation.administrativeReviewMessage)
  }

  @Test func syncAllPreservesQueueOnConflictResult() async throws {
    let env = try makeSyncEnv(backoff: .test)
    let store = ExecutionStore(context: env.context)
    let order = try insertSyncOrder(context: env.context)
    let mutation = try store.enqueueStart(order: order, location: .justification("x"))
    env.http.stubPush([
      MobileDTO.MutationResult(
        mutationId: mutation.mutationId,
        status: "conflict",
        serverRevision: 1,
        message: "reassigned"
      ),
    ])
    env.http.stubPull(pullFixture(cursor: 2))

    try await env.sync.syncAll()

    #expect(mutation.state == LocalMutationState.failed.rawValue)
    #expect(order.localExecutionStatus == LocalExecutionStatus.conflict.rawValue)
    #expect(OrderPresentation.needsAdministrativeReview(order))
    #expect(env.sync.conflictNotice == OrderPresentation.administrativeReviewMessage)
  }
}

// MARK: - Helpers

@MainActor
private final class DelayRecorder {
  private(set) var values: [UInt64] = []
  func record(_ value: UInt64) { values.append(value) }
}

@MainActor
private struct SyncTestEnv {
  let container: ModelContainer
  let context: ModelContext
  let repo: OrdersRepository
  let http: FakeAPIClient
  let keychain: InMemoryKeychain
  let auth: AuthService
  let sync: SyncEngine
}

@MainActor
private func makeSyncEnv(
  backoff: SyncBackoffPolicy = .production,
  sleeper: (@MainActor (UInt64) async -> Void)? = nil
) throws -> SyncTestEnv {
  let container = try makeInMemoryContainer()
  let context = ModelContext(container)
  let repo = OrdersRepository(context: context)
  let http = FakeAPIClient()
  let keychain = InMemoryKeychain()
  try keychain.saveSession(freshSession())
  let auth = AuthService(client: http, keychain: keychain, config: .current)
  let executionStore = ExecutionStore(context: context)
  let uploadPipeline = UploadPipeline(client: http, context: context, executionStore: executionStore)
  let mutationQueue = MutationQueue(client: http, context: context)
  let sync = SyncEngine(
    client: http,
    auth: auth,
    repository: repo,
    mutationQueue: mutationQueue,
    uploadPipeline: uploadPipeline,
    backoff: backoff,
    sleeper: sleeper
  )
  return SyncTestEnv(
    container: container,
    context: context,
    repo: repo,
    http: http,
    keychain: keychain,
    auth: auth,
    sync: sync
  )
}

private func makeInMemoryContainer() throws -> ModelContainer {
  let schema = Schema(OrdersRepository.modelTypes)
  let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
  return try ModelContainer(for: schema, configurations: [configuration])
}

@MainActor
private func insertSyncOrder(context: ModelContext, id: String = "o-local") throws -> LocalWorkOrder {
  let order = LocalWorkOrder(
    id: id,
    serverRevision: 1,
    status: "assigned",
    reviewStatus: "none",
    workOrderType: "CORRECTIVE",
    visitDateTime: "2026-07-21T09:00:00.000Z",
    clientJSON: #"{"id":"c","name":"C"}"#,
    costCenterJSON: #"{"id":"cc","name":"CC","address":"Addr"}"#,
    equipmentJSON: #"{"id":"e","code":"E1","type":null}"#
  )
  // Seed local signature meta so validator canComplete succeeds for COMPLETE enqueue.
  let upload = LocalUpload(
    uploadId: "sig-upload",
    workOrderId: id,
    kind: "SIGNATURE",
    localFilePath: "",
    contentType: "image/png",
    fileSize: 10,
    checksum: "abc",
    state: LocalUploadState.confirmed.rawValue,
    signerName: "Ada",
    workOrder: order
  )
  context.insert(order)
  context.insert(upload)
  try context.save()
  return order
}

private func pullFixture(
  cursor: Int,
  reviewStatus: String = "none",
  status: String = "assigned"
) -> MobileDTO.PullResponse {
  MobileDTO.PullResponse(
    cursor: cursor,
    serverTime: "2026-07-20T12:00:00.000Z",
    workOrders: [
      MobileDTO.WorkOrder(
        id: "o1",
        serverRevision: 1,
        status: status,
        reviewStatus: reviewStatus,
        workOrderType: "CORRECTIVE",
        visitDateTime: "2026-07-21T09:00:00.000Z",
        client: MobileDTO.NamedEntity(id: "c", name: "C"),
        costCenter: MobileDTO.CostCenter(id: "cc", name: "CC", address: "Addr"),
        equipment: MobileDTO.Equipment(id: "e", code: "E1", type: nil),
        component: nil,
        actionType: nil,
        tasks: [
          MobileDTO.Task(
            id: "task1",
            title: "Inspect",
            responseType: "TEXT",
            required: true,
            options: [],
            requiresPhoto: false,
            photoCategory: nil,
            orderIndex: 0,
            templateVersion: 1
          )
        ],
        responses: [],
        materials: [],
        attachments: []
      )
    ],
    deletedWorkOrderIds: []
  )
}

private func freshSession(accessExpiresIn: TimeInterval = 600) -> AuthSession {
  AuthSession(
    accessToken: "access-1",
    refreshToken: "refresh-1",
    accessExpiresAt: Date().addingTimeInterval(accessExpiresIn),
    refreshExpiresAt: Date().addingTimeInterval(86_400),
    technicianId: "t1",
    technicianFullName: "Ada",
    technicianEmail: "ada@example.test"
  )
}

private func sampleTokens(
  access: String,
  refresh: String,
  accessExpiresIn: TimeInterval
) -> MobileDTO.AuthTokens {
  let accessExpires = MobileISO8601.string(from: Date().addingTimeInterval(accessExpiresIn))
  let refreshExpires = MobileISO8601.string(from: Date().addingTimeInterval(30 * 24 * 60 * 60))
  return MobileDTO.AuthTokens(
    accessToken: access,
    refreshToken: refresh,
    accessExpiresAt: accessExpires,
    refreshExpiresAt: refreshExpires,
    technician: MobileDTO.Technician(id: "t1", fullName: "Ada", email: "ada@example.test")
  )
}
