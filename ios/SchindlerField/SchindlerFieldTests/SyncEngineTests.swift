import Foundation
import SwiftData
import Testing
@testable import SchindlerField

@MainActor
struct SyncEngineTests {
  @Test func pullNowAppliesIncrementalCursorAndOrders() async throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let repo = OrdersRepository(context: context)
    let http = FakeAPIClient()
    http.stubPull(pullFixture(cursor: 5))
    let keychain = InMemoryKeychain()
    try keychain.saveSession(freshSession())
    let auth = AuthService(client: http, keychain: keychain, config: .current)
    let sync = SyncEngine(client: http, auth: auth, repository: repo)

    #expect(try repo.syncCursor() == 0)

    try await sync.pullNow()

    #expect(try repo.syncCursor() == 5)
    #expect(try repo.activeOrders().count == 1)
    #expect(try repo.order(id: "o1") != nil)
    #expect(http.pullCallCount == 1)
    #expect(http.lastPullCursor == "0")
    #expect(sync.lastSyncAt != nil)
    #expect(sync.showsOfflineBanner == false)
  }

  @Test func pullNowRetriesOnceAfterUnauthorized() async throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let repo = OrdersRepository(context: context)
    let http = FakeAPIClient()
    http.pullUnauthorizedBeforeSuccess = true
    http.stubPull(pullFixture(cursor: 5))
    http.stubRefresh(sampleTokens(access: "access-2", refresh: "refresh-2", accessExpiresIn: 900))
    let keychain = InMemoryKeychain()
    try keychain.saveSession(freshSession(accessExpiresIn: 600))
    let auth = AuthService(client: http, keychain: keychain, config: .current)
    let sync = SyncEngine(client: http, auth: auth, repository: repo)

    try await sync.pullNow()

    #expect(http.pullCallCount == 2)
    #expect(http.refreshCallCount == 1)
    #expect(keychain.accessToken == "access-2")
    #expect(try repo.syncCursor() == 5)
  }

  @Test func pullNowShowsOfflineBannerOnTransportFailure() async throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let repo = OrdersRepository(context: context)
    let http = FakeAPIClient()
    http.pullTransportError = true
    let keychain = InMemoryKeychain()
    try keychain.saveSession(freshSession())
    let auth = AuthService(client: http, keychain: keychain, config: .current)
    let sync = SyncEngine(client: http, auth: auth, repository: repo)

    do {
      try await sync.pullNow()
      Issue.record("Expected transport failure")
    } catch let error as APIError {
      #expect(error == APIError.transport("offline"))
    }

    #expect(sync.showsOfflineBanner == true)
    #expect(try repo.syncCursor() == 0)
  }
}

// MARK: - Helpers

private func makeInMemoryContainer() throws -> ModelContainer {
  let schema = Schema(OrdersRepository.modelTypes)
  let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
  return try ModelContainer(for: schema, configurations: [configuration])
}

private func pullFixture(cursor: Int) -> MobileDTO.PullResponse {
  MobileDTO.PullResponse(
    cursor: cursor,
    serverTime: "2026-07-20T12:00:00.000Z",
    workOrders: [
      MobileDTO.WorkOrder(
        id: "o1",
        serverRevision: 1,
        status: "assigned",
        reviewStatus: "none",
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
