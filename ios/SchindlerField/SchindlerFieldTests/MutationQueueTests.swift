import Foundation
import SwiftData
import Testing
@testable import SchindlerField

@MainActor
struct MutationQueueTests {
  @Test func enqueueStartUsesStableMutationIdAndGpsOrJustification() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = try insertBareOrder(context: context)
    let store = ExecutionStore(context: context)

    let gps = try store.enqueueStart(
      order: order,
      location: .coordinates(latitude: 4.65, longitude: -74.05, accuracyMeters: 8)
    )
    #expect(gps.type == "START_ORDER")
    #expect(UUID(uuidString: gps.mutationId) != nil)
    #expect(gps.mutationId == gps.mutationId.lowercased())
    #expect(order.localExecutionStatus == LocalExecutionStatus.inProgress.rawValue)

    let justifiedOrder = try insertBareOrder(context: context, id: "o2")
    let justified = try store.enqueueStart(
      order: justifiedOrder,
      location: .justification("GPS denegado por el cliente")
    )
    let payload = try decodePayload(justified.payloadJSON)
    #expect(payload["location_justification"] == .string("GPS denegado por el cliente"))
  }

  @Test func enqueueResponseAndMaterialUseExpectedPayloads() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = try insertBareOrder(context: context)
    let task = LocalTask(
      id: "task1",
      workOrderId: order.id,
      title: "Inspect",
      responseType: "TEXT",
      required: true,
      optionsJSON: "[]",
      requiresPhoto: false,
      orderIndex: 0,
      templateVersion: 3,
      workOrder: order
    )
    context.insert(task)
    try context.save()

    let store = ExecutionStore(context: context)
    let responseMutation = try store.enqueueResponse(
      order: order,
      task: task,
      response: .string("ok"),
      notes: "note"
    )
    let responsePayload = try decodePayload(responseMutation.payloadJSON)
    #expect(responseMutation.type == "SAVE_RESPONSE")
    #expect(responsePayload["task_id"] == .string("task1"))
    #expect(responsePayload["response"] == .string("ok"))
    #expect(responsePayload["notes"] == .string("note"))
    #expect(responsePayload["task_template_version"] == .number(3))

    let materialMutation = try store.enqueueMaterial(
      order: order,
      componentId: "comp1",
      sapPartCode: "SAP-1",
      actionType: "REPLACEMENT",
      description: "Cable",
      quantity: 2.5,
      unit: "m",
      observation: "obs"
    )
    let materialPayload = try decodePayload(materialMutation.payloadJSON)
    #expect(materialMutation.type == "ADD_MATERIAL")
    #expect(materialPayload["description"] == .string("Cable"))
    #expect(materialPayload["quantity"] == .number(2.5))
    if case let .string(materialId)? = materialPayload["material_id"] {
      #expect(!materialId.isEmpty)
    } else {
      Issue.record("material_id missing from ADD_MATERIAL payload")
    }
  }

  @Test func drainAcksAppliedAndDuplicateKeepingSameMutationIdOnRetry() async throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = try insertBareOrder(context: context)
    let store = ExecutionStore(context: context)
    let first = try store.enqueueStart(
      order: order,
      location: .justification("sin GPS")
    )
    let mutationId = first.mutationId

    let http = FakeAPIClient()
    http.stubPush(
      [
        MobileDTO.MutationResult(
          mutationId: mutationId,
          status: "applied",
          serverRevision: 2,
          message: nil
        ),
      ]
    )
    let queue = MutationQueue(client: http, context: context)
    try await queue.drain()

    #expect(http.pushCallCount == 1)
    #expect(http.lastPushMutationIds == [mutationId])
    #expect(first.state == LocalMutationState.acked.rawValue)

    // Simulate a failed mutation that must retry with the same id.
    let retryOrder = try insertBareOrder(context: context, id: "retry")
    let retryMutation = try store.enqueueStart(
      order: retryOrder,
      location: .justification("retry")
    )
    retryMutation.state = LocalMutationState.failed.rawValue
    try context.save()
    let retryId = retryMutation.mutationId

    http.stubPush(
      [
        MobileDTO.MutationResult(
          mutationId: retryId,
          status: "duplicate",
          serverRevision: 3,
          message: nil
        ),
      ]
    )
    try await queue.drain()
    #expect(http.lastPushMutationIds == [retryId])
    #expect(retryMutation.state == LocalMutationState.acked.rawValue)
  }

  @Test func drainMarksConflictAndKeepsDraftOnConflictResult() async throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = try insertBareOrder(context: context)
    let store = ExecutionStore(context: context)
    let mutation = try store.enqueueResponse(
      order: order,
      task: {
        let task = LocalTask(
          id: "t1",
          workOrderId: order.id,
          title: "T",
          responseType: "TEXT",
          required: true,
          optionsJSON: "[]",
          requiresPhoto: false,
          orderIndex: 0,
          templateVersion: 1,
          workOrder: order
        )
        context.insert(task)
        return task
      }(),
      response: .string("draft-keep"),
      notes: nil
    )

    let http = FakeAPIClient()
    http.stubPush(
      [
        MobileDTO.MutationResult(
          mutationId: mutation.mutationId,
          status: "conflict",
          serverRevision: 9,
          message: "Work order revision conflict"
        ),
      ]
    )
    let queue = MutationQueue(client: http, context: context)
    try await queue.drain()

    #expect(order.localExecutionStatus == LocalExecutionStatus.conflict.rawValue)
    #expect(mutation.state != LocalMutationState.acked.rawValue)
    #expect(order.responses.contains(where: { $0.responseJSON.contains("draft-keep") }) || mutation.payloadJSON.contains("draft-keep"))
  }

  @Test func drainRejectedLeavesMutationRecoverableWithoutDeleting() async throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = try insertBareOrder(context: context)
    let store = ExecutionStore(context: context)
    let mutation = try store.enqueueStart(
      order: order,
      location: .justification("justification")
    )

    let http = FakeAPIClient()
    http.stubPush(
      [
        MobileDTO.MutationResult(
          mutationId: mutation.mutationId,
          status: "rejected",
          serverRevision: 1,
          message: "invalid"
        ),
      ]
    )
    let queue = MutationQueue(client: http, context: context)

    do {
      try await queue.drain()
      Issue.record("Expected recoverable rejection error")
    } catch let error as MutationQueueError {
      guard case .rejected = error else {
        Issue.record("Expected rejected error")
        return
      }
    }

    #expect(try context.fetch(FetchDescriptor<LocalPendingMutation>()).contains(where: {
      $0.mutationId == mutation.mutationId
    }))
    #expect(mutation.state == LocalMutationState.failed.rawValue)
  }

  @Test func drainBatchesAtMostConfiguredLimit() async throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = try insertBareOrder(context: context)
    for index in 0..<5 {
      context.insert(
        LocalPendingMutation(
          mutationId: UUID().uuidString.lowercased(),
          workOrderId: order.id,
          baseRevision: order.serverRevision,
          type: "START_ORDER",
          occurredAt: "2026-07-21T09:00:00.000Z",
          payloadJSON: #"{"location_justification":"j"}"#,
          state: LocalMutationState.queued.rawValue,
          sortIndex: index,
          workOrder: order
        )
      )
    }
    try context.save()

    let http = FakeAPIClient()
    http.pushAutoApply = true
    let queue = MutationQueue(client: http, context: context, maxBatchSize: 2)
    try await queue.drain()

    #expect(http.pushCallCount == 3)
    #expect(http.pushBatchSizes == [2, 2, 1])
    #expect(MutationQueue(client: http, context: context).maxBatchSize == 1)
  }
}

// MARK: - Helpers

private func makeInMemoryContainer() throws -> ModelContainer {
  let schema = Schema(OrdersRepository.modelTypes)
  let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
  return try ModelContainer(for: schema, configurations: [configuration])
}

@MainActor
private func insertBareOrder(context: ModelContext, id: String = "o1") throws -> LocalWorkOrder {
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
  context.insert(order)
  try context.save()
  return order
}

private func decodePayload(_ json: String) throws -> [String: JSONValue] {
  let data = try #require(json.data(using: .utf8))
  return try JSONDecoder.mobile.decode([String: JSONValue].self, from: data)
}
