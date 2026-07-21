import Foundation
import SwiftData

enum MutationQueueError: Error, Equatable {
  case rejected(mutationId: String, message: String?)
  case encodingFailed
}

@MainActor
final class MutationQueue {
  /// Push one mutation at a time so `base_revision` tracks the latest server revision.
  var maxBatchSize = 1

  private let client: any APIRequesting
  private let context: ModelContext
  private let decoder = JSONDecoder.mobile

  init(client: any APIRequesting, context: ModelContext, maxBatchSize: Int = 1) {
    self.client = client
    self.context = context
    self.maxBatchSize = maxBatchSize
  }

  func drain() async throws {
    var rejectedError: MutationQueueError?
    var attemptedIds = Set<String>()

    while true {
      let batch = try fetchDrainBatch().filter { !attemptedIds.contains($0.mutationId) }
      guard !batch.isEmpty else { break }

      for mutation in batch {
        attemptedIds.insert(mutation.mutationId)
        mutation.state = LocalMutationState.inFlight.rawValue
      }
      try context.save()

      // Build DTOs with the *current* order revision so prior acks in this drain are visible.
      let body = MobileDTO.PushRequest(mutations: try batch.map(makeDTO))
      let response: MobileDTO.PushResponse
      do {
        response = try await client.request(
          MobileDTO.PushResponse.self,
          method: "POST",
          path: "api/mobile/v1/sync/push",
          queryItems: [],
          body: body,
          authenticated: true
        )
      } catch {
        for mutation in batch {
          mutation.state = LocalMutationState.failed.rawValue
        }
        try context.save()
        throw error
      }

      let resultsByID = Dictionary(uniqueKeysWithValues: response.mutations.map { ($0.mutationId, $0) })
      for mutation in batch {
        guard let result = resultsByID[mutation.mutationId] else {
          mutation.state = LocalMutationState.failed.rawValue
          continue
        }
        try apply(result: result, to: mutation)
        if result.status == "rejected" {
          rejectedError = .rejected(mutationId: result.mutationId, message: result.message)
        }
      }
      try context.save()

      if batch.count < maxBatchSize {
        break
      }
    }

    if let rejectedError {
      throw rejectedError
    }
  }

  private func fetchDrainBatch() throws -> [LocalPendingMutation] {
    let queued = LocalMutationState.queued.rawValue
    let failed = LocalMutationState.failed.rawValue
    let limit = maxBatchSize
    var descriptor = FetchDescriptor<LocalPendingMutation>(
      predicate: #Predicate { mutation in
        mutation.state == queued || mutation.state == failed
      },
      sortBy: [SortDescriptor(\.sortIndex, order: .forward)]
    )
    descriptor.fetchLimit = limit
    return try context.fetch(descriptor)
  }

  private func makeDTO(_ mutation: LocalPendingMutation) throws -> MobileDTO.Mutation {
    guard let data = mutation.payloadJSON.data(using: .utf8) else {
      throw MutationQueueError.encodingFailed
    }
    let payload = try decoder.decode([String: JSONValue].self, from: data)
    let order = try resolveOrder(for: mutation)
    // Prefer the latest known server revision so sequential drain stays merge-safe.
    let baseRevision = order.map { max(mutation.baseRevision, $0.serverRevision) } ?? mutation.baseRevision
    mutation.baseRevision = baseRevision
    return MobileDTO.Mutation(
      mutationId: mutation.mutationId,
      workOrderId: mutation.workOrderId,
      baseRevision: baseRevision,
      type: mutation.type,
      occurredAt: mutation.occurredAt,
      payload: payload
    )
  }

  private func apply(result: MobileDTO.MutationResult, to mutation: LocalPendingMutation) throws {
    let order = try resolveOrder(for: mutation)
    switch result.status {
    case "applied", "duplicate":
      mutation.state = LocalMutationState.acked.rawValue
      if let order {
        order.serverRevision = max(order.serverRevision, result.serverRevision)
        order.pendingCount = pendingCount(for: order)
        if mutation.type == "COMPLETE_ORDER",
           order.localExecutionStatus == LocalExecutionStatus.completedPendingSync.rawValue
        {
          order.localExecutionStatus = LocalExecutionStatus.synced.rawValue
        }
      }

    case "conflict":
      mutation.state = LocalMutationState.failed.rawValue
      if let order {
        order.localExecutionStatus = LocalExecutionStatus.conflict.rawValue
        order.pendingCount = pendingCount(for: order)
      }

    case "rejected":
      mutation.state = LocalMutationState.failed.rawValue
      if let order {
        order.pendingCount = pendingCount(for: order)
      }

    default:
      mutation.state = LocalMutationState.failed.rawValue
    }
  }

  private func resolveOrder(for mutation: LocalPendingMutation) throws -> LocalWorkOrder? {
    if let order = mutation.workOrder {
      return order
    }
    return try fetchOrder(id: mutation.workOrderId)
  }

  private func fetchOrder(id: String) throws -> LocalWorkOrder? {
    let targetID = id
    var descriptor = FetchDescriptor<LocalWorkOrder>(
      predicate: #Predicate { $0.id == targetID }
    )
    descriptor.fetchLimit = 1
    return try context.fetch(descriptor).first
  }

  private func pendingCount(for order: LocalWorkOrder) -> Int {
    order.pendingMutations.filter {
      $0.state == LocalMutationState.queued.rawValue
        || $0.state == LocalMutationState.inFlight.rawValue
        || $0.state == LocalMutationState.failed.rawValue
    }.count
  }
}
