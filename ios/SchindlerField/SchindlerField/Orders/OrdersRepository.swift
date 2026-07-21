import Foundation
import SwiftData

final class OrdersRepository {
  static let modelTypes: [any PersistentModel.Type] = [
    LocalWorkOrder.self,
    LocalTask.self,
    LocalResponse.self,
    LocalMaterial.self,
    LocalAttachmentMeta.self,
    LocalPendingMutation.self,
    LocalUpload.self,
    LocalSyncState.self,
  ]

  private let context: ModelContext
  private let encoder = JSONEncoder.mobile
  private let decoder = JSONDecoder.mobile

  init(context: ModelContext) {
    self.context = context
  }

  func apply(_ pull: MobileDTO.PullResponse) throws {
    for dto in pull.workOrders {
      try upsert(workOrder: dto)
    }

    for deletedID in pull.deletedWorkOrderIds {
      try handleDeletedWorkOrder(id: deletedID)
    }

    let syncState = try fetchOrCreateSyncState()
    syncState.cursor = pull.cursor
    if let serverTime = MobileISO8601.date(from: pull.serverTime) {
      syncState.lastSyncAt = serverTime
    } else {
      syncState.lastSyncAt = Date()
    }
    syncState.lastError = nil

    try context.save()
  }

  func activeOrders() throws -> [LocalWorkOrder] {
    var descriptor = FetchDescriptor<LocalWorkOrder>(
      sortBy: [SortDescriptor(\.visitDateTime, order: .forward)]
    )
    descriptor.relationshipKeyPathsForPrefetching = [\.tasks]
    return try context.fetch(descriptor)
  }

  func order(id: String) throws -> LocalWorkOrder? {
    let targetID = id
    var descriptor = FetchDescriptor<LocalWorkOrder>(
      predicate: #Predicate { $0.id == targetID }
    )
    descriptor.fetchLimit = 1
    descriptor.relationshipKeyPathsForPrefetching = [\.tasks]
    return try context.fetch(descriptor).first
  }

  func syncCursor() throws -> Int {
    try fetchOrCreateSyncState().cursor
  }

  /// Clears all local OT/sync state so the next pull is a full baseline (`cursor = 0`).
  /// Call on logout and whenever the authenticated technician changes.
  func resetLocalStore() throws {
    try deleteAll(LocalWorkOrder.self)
    try deleteAll(LocalTask.self)
    try deleteAll(LocalResponse.self)
    try deleteAll(LocalMaterial.self)
    try deleteAll(LocalAttachmentMeta.self)
    try deleteAll(LocalPendingMutation.self)
    try deleteAll(LocalUpload.self)
    try deleteAll(LocalSyncState.self)
    context.insert(LocalSyncState(id: "default", cursor: 0, lastSyncAt: nil, lastError: nil))
    try context.save()
  }

  private func deleteAll<T: PersistentModel>(_ type: T.Type) throws {
    let items = try context.fetch(FetchDescriptor<T>())
    for item in items {
      context.delete(item)
    }
  }

  // MARK: - Private

  private func upsert(workOrder dto: MobileDTO.WorkOrder) throws {
    let existing = try order(id: dto.id)
    let order: LocalWorkOrder
    if let existing {
      order = existing
    } else {
      let created = LocalWorkOrder(
        id: dto.id,
        serverRevision: dto.serverRevision,
        status: dto.status,
        reviewStatus: dto.reviewStatus,
        workOrderType: dto.workOrderType,
        visitDateTime: dto.visitDateTime,
        clientJSON: try encodeJSON(dto.client),
        costCenterJSON: try encodeJSON(dto.costCenter),
        equipmentJSON: try encodeJSON(dto.equipment),
        componentJSON: try dto.component.map(encodeJSON),
        actionType: dto.actionType
      )
      context.insert(created)
      order = created
    }

    order.serverRevision = dto.serverRevision
    order.status = dto.status
    order.reviewStatus = dto.reviewStatus
    order.workOrderType = dto.workOrderType
    order.visitDateTime = dto.visitDateTime
    order.clientJSON = try encodeJSON(dto.client)
    order.costCenterJSON = try encodeJSON(dto.costCenter)
    order.equipmentJSON = try encodeJSON(dto.equipment)
    order.componentJSON = try dto.component.map(encodeJSON)
    order.actionType = dto.actionType

    try replaceServerChildren(on: order, from: dto)
    order.pendingCount = order.pendingMutations.filter {
      $0.state == LocalMutationState.queued.rawValue
        || $0.state == LocalMutationState.inFlight.rawValue
        || $0.state == LocalMutationState.failed.rawValue
    }.count
  }

  private func replaceServerChildren(on order: LocalWorkOrder, from dto: MobileDTO.WorkOrder) throws {
    let preserveDraft = shouldPreserveLocalDraft(order)

    for task in order.tasks {
      context.delete(task)
    }
    order.tasks = []

    if !preserveDraft {
      for response in order.responses {
        context.delete(response)
      }
      for material in order.materials {
        context.delete(material)
      }
      for attachment in order.attachments {
        context.delete(attachment)
      }
      order.responses = []
      order.materials = []
      order.attachments = []
    }

    for taskDTO in dto.tasks {
      let task = LocalTask(
        id: taskDTO.id,
        workOrderId: dto.id,
        title: taskDTO.title,
        responseType: taskDTO.responseType,
        required: taskDTO.required,
        optionsJSON: try encodeJSON(taskDTO.options),
        requiresPhoto: taskDTO.requiresPhoto,
        photoCategory: taskDTO.photoCategory,
        orderIndex: taskDTO.orderIndex,
        templateVersion: taskDTO.templateVersion,
        workOrder: order
      )
      context.insert(task)
    }

    if preserveDraft {
      // Keep local responses / materials / attachments until mutations flush.
      return
    }

    for responseDTO in dto.responses {
      let response = LocalResponse(
        id: responseDTO.id,
        workOrderTaskId: responseDTO.workOrderTaskId,
        deviceId: responseDTO.deviceId,
        responseJSON: try encodeJSON(responseDTO.response),
        notes: responseDTO.notes,
        completedAt: responseDTO.completedAt,
        workOrder: order
      )
      context.insert(response)
    }

    for materialDTO in dto.materials {
      let material = LocalMaterial(
        id: materialDTO.id,
        componentId: materialDTO.componentId,
        sapPartCode: materialDTO.sapPartCode,
        actionType: materialDTO.actionType,
        materialDescription: materialDTO.description,
        quantity: materialDTO.quantity,
        unit: materialDTO.unit,
        observation: materialDTO.observation,
        workOrder: order
      )
      context.insert(material)
    }

    for attachmentDTO in dto.attachments {
      let attachment = LocalAttachmentMeta(
        id: attachmentDTO.id,
        workOrderTaskId: attachmentDTO.workOrderTaskId,
        fileUrl: attachmentDTO.fileUrl,
        category: attachmentDTO.category,
        r2Key: attachmentDTO.r2Key,
        contentType: attachmentDTO.contentType,
        fileSize: attachmentDTO.fileSize,
        checksum: attachmentDTO.checksum,
        confirmedAt: attachmentDTO.confirmedAt,
        workOrder: order
      )
      context.insert(attachment)
    }
  }

  /// Avoid wiping in-progress field work when pull races with pending sync or conflict review.
  private func shouldPreserveLocalDraft(_ order: LocalWorkOrder) -> Bool {
    if order.localExecutionStatus == LocalExecutionStatus.conflict.rawValue {
      return true
    }
    if order.localExecutionStatus == LocalExecutionStatus.completedPendingSync.rawValue {
      return true
    }
    let hasPendingMutations = order.pendingMutations.contains {
      $0.state == LocalMutationState.queued.rawValue
        || $0.state == LocalMutationState.inFlight.rawValue
        || $0.state == LocalMutationState.failed.rawValue
    }
    if hasPendingMutations { return true }

    let hasPendingUploads = order.uploads.contains {
      !$0.localFilePath.isEmpty
        && ($0.state == LocalUploadState.pendingPrepare.rawValue
          || $0.state == LocalUploadState.prepared.rawValue
          || $0.state == LocalUploadState.uploaded.rawValue
          || $0.state == LocalUploadState.failed.rawValue)
    }
    return hasPendingUploads
  }

  private func handleDeletedWorkOrder(id: String) throws {
    guard let order = try self.order(id: id) else { return }

    let hasPending = order.pendingMutations.contains { mutation in
      mutation.state == LocalMutationState.queued.rawValue
        || mutation.state == LocalMutationState.inFlight.rawValue
        || mutation.state == LocalMutationState.failed.rawValue
    }

    if hasPending {
      order.localExecutionStatus = LocalExecutionStatus.conflict.rawValue
      return
    }

    context.delete(order)
  }

  private func fetchOrCreateSyncState() throws -> LocalSyncState {
    let singletonID = "default"
    var descriptor = FetchDescriptor<LocalSyncState>(
      predicate: #Predicate { $0.id == singletonID }
    )
    descriptor.fetchLimit = 1
    if let existing = try context.fetch(descriptor).first {
      return existing
    }
    let created = LocalSyncState()
    context.insert(created)
    return created
  }

  private func encodeJSON<T: Encodable>(_ value: T) throws -> String {
    let data = try encoder.encode(value)
    guard let string = String(data: data, encoding: .utf8) else {
      throw OrdersRepositoryError.encodingFailed
    }
    return string
  }
}

enum OrdersRepositoryError: Error {
  case encodingFailed
}
