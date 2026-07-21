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
  private let decoder = JSONDecoder.mobile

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

    // Keep a single local response per task (latest wins).
    for existing in order.responses where existing.workOrderTaskId == task.id {
      context.delete(existing)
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

    // Coalesce queued SAVE_RESPONSE for the same task instead of stacking mutations.
    if let pending = order.pendingMutations.first(where: {
      $0.type == "SAVE_RESPONSE"
        && ($0.state == LocalMutationState.queued.rawValue || $0.state == LocalMutationState.failed.rawValue)
        && payloadTaskId($0.payloadJSON) == task.id
    }) {
      pending.payloadJSON = try encodeJSON(payload)
      pending.occurredAt = MobileISO8601.string(from: Date())
      pending.baseRevision = order.serverRevision
      pending.state = LocalMutationState.queued.rawValue
      order.pendingCount = pendingCount(for: order)
      try context.save()
      return pending
    }

    let mutation = try enqueue(order: order, type: "SAVE_RESPONSE", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueMaterialNote(order: LocalWorkOrder, description: String) throws -> LocalPendingMutation {
    let note = description.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !note.isEmpty else {
      throw ExecutionStoreError.emptyMaterialNote
    }

    let materialId = UUID().uuidString.lowercased()
    let material = LocalMaterial(
      id: materialId,
      materialDescription: note,
      quantity: 1,
      workOrder: order
    )
    context.insert(material)

    let payload: [String: JSONValue] = [
      "material_id": .string(materialId),
      "description": .string(note),
      "quantity": .number(1),
      "component_id": .null,
      "sap_part_code": .null,
      "action_type": .null,
      "unit": .null,
      "observation": .null,
    ]

    let mutation = try enqueue(order: order, type: "ADD_MATERIAL", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueUpdateMaterialNote(
    order: LocalWorkOrder,
    material: LocalMaterial,
    description: String
  ) throws -> LocalPendingMutation {
    let note = description.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !note.isEmpty else {
      throw ExecutionStoreError.emptyMaterialNote
    }
    guard material.workOrder?.id == order.id else {
      throw ExecutionStoreError.materialNotInOrder
    }

    material.materialDescription = note
    material.quantity = 1
    material.unit = nil
    material.observation = nil
    material.componentId = nil
    material.sapPartCode = nil
    material.actionType = nil

    let payload: [String: JSONValue] = [
      "material_id": .string(material.id),
      "description": .string(note),
      "quantity": .number(1),
      "component_id": .null,
      "sap_part_code": .null,
      "action_type": .null,
      "unit": .null,
      "observation": .null,
    ]

    let mutation = try enqueue(order: order, type: "UPDATE_MATERIAL", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  @discardableResult
  func enqueueRemoveMaterial(order: LocalWorkOrder, material: LocalMaterial) throws -> LocalPendingMutation {
    guard material.workOrder?.id == order.id else {
      throw ExecutionStoreError.materialNotInOrder
    }

    let materialId = material.id
    let payload: [String: JSONValue] = [
      "material_id": .string(materialId),
    ]

    context.delete(material)

    let mutation = try enqueue(order: order, type: "REMOVE_MATERIAL", payload: payload)
    order.pendingCount = pendingCount(for: order)
    try context.save()
    return mutation
  }

  /// Legacy warehouse-style add kept for tests; field UI uses `enqueueMaterialNote`.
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

    let materialId = UUID().uuidString.lowercased()
    let material = LocalMaterial(
      id: materialId,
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
      "material_id": .string(materialId),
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

  private func payloadTaskId(_ json: String) -> String? {
    guard let data = json.data(using: .utf8),
          let payload = try? decoder.decode([String: JSONValue].self, from: data),
          case let .string(taskId)? = payload["task_id"]
    else {
      return nil
    }
    return taskId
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
  case emptyMaterialNote
  case materialNotInOrder
  case encodingFailed
  case validationFailed([ExecutionValidationIssue])
}
