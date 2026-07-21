import Foundation
import SwiftData
import Testing
@testable import SchindlerField

struct OrderPresentationTests {
  @Test func prioritizesInProgressThenVisitDate() throws {
    let schema = Schema(OrdersRepository.modelTypes)
    let config = ModelConfiguration(isStoredInMemoryOnly: true)
    let container = try ModelContainer(for: schema, configurations: config)
    let context = ModelContext(container)

    let later = makeOrder(
      id: "later",
      status: "assigned",
      visit: "2026-07-22T10:00:00.000Z",
      context: context
    )
    let sooner = makeOrder(
      id: "sooner",
      status: "assigned",
      visit: "2026-07-21T09:00:00.000Z",
      context: context
    )
    let inProgress = makeOrder(
      id: "active",
      status: "in_progress",
      visit: "2026-07-25T09:00:00.000Z",
      context: context
    )
    let completed = makeOrder(
      id: "done",
      status: "completed",
      visit: "2026-07-20T09:00:00.000Z",
      context: context
    )

    let sorted = OrderPresentation.prioritized([later, sooner, inProgress, completed])
    #expect(sorted.map(\.id) == ["active", "sooner", "later", "done"])
    #expect(OrderPresentation.nextOrder(from: sorted)?.id == "active")
  }

  private func makeOrder(
    id: String,
    status: String,
    visit: String,
    context: ModelContext
  ) -> LocalWorkOrder {
    let order = LocalWorkOrder(
      id: id,
      serverRevision: 1,
      status: status,
      reviewStatus: "none",
      workOrderType: "CORRECTIVE",
      visitDateTime: visit,
      clientJSON: #"{"id":"c","name":"Cliente"}"#,
      costCenterJSON: #"{"id":"cc","name":"CC","address":"Calle 1"}"#,
      equipmentJSON: #"{"id":"e","code":"EQ-1","type":null}"#
    )
    context.insert(order)
    return order
  }
}
