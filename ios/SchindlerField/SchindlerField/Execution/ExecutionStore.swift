import Foundation
import SwiftData

enum StartLocation: Sendable, Equatable {
  case coordinates(latitude: Double, longitude: Double, accuracyMeters: Double?)
  case justification(String)
}

@MainActor
final class ExecutionStore {
  private let context: ModelContext
  private let validator: ExecutionValidator
  private let encoder = JSONEncoder.mobile

  init(context: ModelContext, validator: ExecutionValidator = ExecutionValidator()) {
    self.context = context
    self.validator = validator
  }

  func canComplete(_ order: LocalWorkOrder) -> Bool {
    validator.canComplete(order)
  }

  func validateCompletion(_ order: LocalWorkOrder) -> [ExecutionValidationIssue] {
    validator.validateCompletion(order)
  }

  @discardableResult
  func enqueueStart(order: LocalWorkOrder, location: StartLocation) throws -> LocalPendingMutation {
    let payload: [String: JSONValue]
    switch location {
    case let .coordinates(latitude, longitude, accuracyMeters):
      var values: [String: JSONValue] = [
        "latitude": .number(latitude),
        "longitude": .number(longitude),
      ]
      if let accuracyMeters {
        values["accuracy_meters"] = .number(accuracyMeters)
      }
      payload = values
    case let .justification(text):
      let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !trimmed.isEmpty else {
        throw ExecutionStoreError.invalidLocationJustification
      }
      payload = ["location_justification": .string(trimmed)]
    }

    let mutation = try enqueue(
      order: order,
      type: "START_ORDER",
      payload: payload
    )
    order.localExecutionStatus = LocalExecutionStatus.inProgress.rawValue
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueResponse(
    order: LocalWorkOrder,
    task: LocalTask,
    response: JSONValue,
    notes: String?
  ) throws -> LocalPendingMutation {
    var payload: [String: JSONValue] = [
      "task_id": .string(task.id),
      "response": response,
      "task_template_version": .number(Double(task.templateVersion)),
    ]
    if let notes {
      payload["notes"] = .string(notes)
    } else {
      payload["notes"] = .null
    }

    let localResponse = LocalResponse(
      id: UUID().uuidString.lowercased(),
      workOrderTaskId: task.id,
      responseJSON: try encodeJSON(response),
      notes: notes,
      completedAt: MobileISO8601.string(from: Date()),
      workOrder: order
    )
    context.insert(localResponse)

    let mutation = try enqueue(order: order, type: "SAVE_RESPONSE", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueMaterial(
    order: LocalWorkOrder,
    componentId: String?,
    sapPartCode: String?,
    actionType: String?,
    description: String,
    quantity: Double,
    unit: String?,
    observation: String?
  ) throws -> LocalPendingMutation {
    guard quantity > 0 else {
      throw ExecutionStoreError.invalidQuantity
    }

    let material = LocalMaterial(
      id: UUID().uuidString.lowercased(),
      componentId: componentId,
      sapPartCode: sapPartCode,
      actionType: actionType,
      materialDescription: description,
      quantity: quantity,
      unit: unit,
      observation: observation,
      workOrder: order
    )
    context.insert(material)

    let payload: [String: JSONValue] = [
      "component_id": componentId.map(JSONValue.string) ?? .null,
      "sap_part_code": sapPartCode.map(JSONValue.string) ?? .null,
      "action_type": actionType.map(JSONValue.string) ?? .null,
      "description": .string(description),
      "quantity": .number(quantity),
      "unit": unit.map(JSONValue.string) ?? .null,
      "observation": observation.map(JSONValue.string) ?? .null,
    ]

    let mutation = try enqueue(order: order, type: "ADD_MATERIAL", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueComplete(order: LocalWorkOrder) throws -> LocalPendingMutation {
    let issues = validator.validateCompletion(order)
    guard issues.isEmpty else {
      throw ExecutionStoreError.validationFailed(issues)
    }

    let mutation = try enqueue(order: order, type: "COMPLETE_ORDER", payload: [:])
    order.localExecutionStatus = LocalExecutionStatus.completedPendingSync.rawValue
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueRegisterAttachment(
    order: LocalWorkOrder,
    attachmentId: String,
    taskId: String?,
    category: String?
  ) throws -> LocalPendingMutation {
    var payload: [String: JSONValue] = [
      "attachment_id": .string(attachmentId),
    ]
    if let taskId {
      payload["task_id"] = .string(taskId)
    } else {
      payload["task_id"] = .null
    }
    if let category {
      payload["category"] = .string(category)
    } else {
      payload["category"] = .null
    }
    let mutation = try enqueue(order: order, type: "REGISTER_ATTACHMENT", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueSaveSignature(
    order: LocalWorkOrder,
    uploadId: String,
    signerName: String,
    signerTitle: String?
  ) throws -> LocalPendingMutation {
    var payload: [String: JSONValue] = [
      "upload_id": .string(uploadId),
      "signer_name": .string(signerName),
    ]
    if let signerTitle {
      payload["signer_title"] = .string(signerTitle)
    } else {
      payload["signer_title"] = .null
    }
    let mutation = try enqueue(order: order, type: "SAVE_SIGNATURE", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  private func enqueue(
    order: LocalWorkOrder,
    type: String,
    payload: [String: JSONValue]
  ) throws -> LocalPendingMutation {
    let mutation = LocalPendingMutation(
      mutationId: UUID().uuidString.lowercased(),
      workOrderId: order.id,
      baseRevision: order.serverRevision,
      type: type,
      occurredAt: MobileISO8601.string(from: Date()),
      payloadJSON: try encodeJSON(payload),
      state: LocalMutationState.queued.rawValue,
      sortIndex: try nextSortIndex(),
      workOrder: order
    )
    context.insert(mutation)
    return mutation
  }

  private func nextSortIndex() throws -> Int {
    let descriptor = FetchDescriptor<LocalPendingMutation>(
      sortBy: [SortDescriptor(\.sortIndex, order: .reverse)]
    )
    let maxIndex = try context.fetch(descriptor).first?.sortIndex ?? -1
    return maxIndex + 1
  }

  private func pendingCount(for order: LocalWorkOrder) -> Int {
    order.pendingMutations.filter {
      $0.state == LocalMutationState.queued.rawValue
        || $0.state == LocalMutationState.inFlight.rawValue
        || $0.state == LocalMutationState.failed.rawValue
    }.count
  }

  private func encodeJSON<T: Encodable>(_ value: T) throws -> String {
    let data = try encoder.encode(value)
    guard let string = String(data: data, encoding: .utf8) else {
      throw ExecutionStoreError.encodingFailed
    }
    return string
  }
}

enum ExecutionStoreError: Error, Equatable {
  case invalidLocationJustification
  case invalidQuantity
  case encodingFailed
  case validationFailed([ExecutionValidationIssue])
}
