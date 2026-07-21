import Foundation
import SwiftData
import Testing
@testable import SchindlerField

struct OrdersRepositoryTests {
  @Test func upsertPullInsertsWorkOrderAndTasks() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let repo = OrdersRepository(context: context)

    try repo.apply(pullFixture())

    #expect(try repo.activeOrders().count == 1)
    #expect(try repo.order(id: "o1")?.tasks.count == 1)
  }

  @Test func applyDeletesWorkOrderWithoutPendingMutations() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let repo = OrdersRepository(context: context)

    try repo.apply(pullFixture(cursor: 1))
    #expect(try repo.activeOrders().count == 1)

    try repo.apply(
      MobileDTO.PullResponse(
        cursor: 2,
        serverTime: "2026-07-20T13:00:00.000Z",
        workOrders: [],
        deletedWorkOrderIds: ["o1"]
      )
    )

    #expect(try repo.activeOrders().isEmpty)
    #expect(try repo.order(id: "o1") == nil)
    #expect(try repo.syncCursor() == 2)
  }

  @Test func applyMarksConflictWhenDeletedOrderHasPendingMutations() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let repo = OrdersRepository(context: context)

    try repo.apply(pullFixture(cursor: 1))
    let order = try #require(try repo.order(id: "o1"))
    context.insert(
      LocalPendingMutation(
        mutationId: "m1",
        workOrderId: "o1",
        baseRevision: 1,
        type: "START_ORDER",
        occurredAt: "2026-07-20T12:05:00.000Z",
        payloadJSON: "{}",
        state: "queued",
        sortIndex: 0,
        workOrder: order
      )
    )
    try context.save()

    try repo.apply(
      MobileDTO.PullResponse(
        cursor: 2,
        serverTime: "2026-07-20T13:00:00.000Z",
        workOrders: [],
        deletedWorkOrderIds: ["o1"]
      )
    )

    let conflicted = try #require(try repo.order(id: "o1"))
    #expect(conflicted.localExecutionStatus == LocalExecutionStatus.conflict.rawValue)
    #expect(try repo.activeOrders().count == 1)
  }
}

// MARK: - Helpers

private func makeInMemoryContainer() throws -> ModelContainer {
  let schema = Schema(OrdersRepository.modelTypes)
  let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
  return try ModelContainer(for: schema, configurations: [configuration])
}

private func pullFixture(cursor: Int = 3) -> MobileDTO.PullResponse {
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
