import Foundation
import SwiftData

enum LocalExecutionStatus: String, Codable, Sendable {
  case downloaded
  case inProgress
  case completedPendingSync
  case synced
  case conflict
}

enum LocalMutationState: String, Codable, Sendable {
  case queued
  case inFlight
  case acked
  case failed
}

enum LocalUploadState: String, Codable, Sendable {
  case pendingPrepare
  case prepared
  case uploaded
  case confirmed
  case failed
}

@Model
final class LocalWorkOrder {
  @Attribute(.unique) var id: String
  var serverRevision: Int
  var status: String
  var reviewStatus: String
  var workOrderType: String
  var visitDateTime: String?
  var clientJSON: String
  var costCenterJSON: String
  var equipmentJSON: String
  var componentJSON: String?
  var actionType: String?
  var localExecutionStatus: String
  var pendingCount: Int

  @Relationship(deleteRule: .cascade, inverse: \LocalTask.workOrder)
  var tasks: [LocalTask] = []

  @Relationship(deleteRule: .cascade, inverse: \LocalResponse.workOrder)
  var responses: [LocalResponse] = []

  @Relationship(deleteRule: .cascade, inverse: \LocalMaterial.workOrder)
  var materials: [LocalMaterial] = []

  @Relationship(deleteRule: .cascade, inverse: \LocalAttachmentMeta.workOrder)
  var attachments: [LocalAttachmentMeta] = []

  @Relationship(deleteRule: .cascade, inverse: \LocalPendingMutation.workOrder)
  var pendingMutations: [LocalPendingMutation] = []

  @Relationship(deleteRule: .cascade, inverse: \LocalUpload.workOrder)
  var uploads: [LocalUpload] = []

  init(
    id: String,
    serverRevision: Int,
    status: String,
    reviewStatus: String,
    workOrderType: String,
    visitDateTime: String? = nil,
    clientJSON: String,
    costCenterJSON: String,
    equipmentJSON: String,
    componentJSON: String? = nil,
    actionType: String? = nil,
    localExecutionStatus: String = LocalExecutionStatus.downloaded.rawValue,
    pendingCount: Int = 0
  ) {
    self.id = id
    self.serverRevision = serverRevision
    self.status = status
    self.reviewStatus = reviewStatus
    self.workOrderType = workOrderType
    self.visitDateTime = visitDateTime
    self.clientJSON = clientJSON
    self.costCenterJSON = costCenterJSON
    self.equipmentJSON = equipmentJSON
    self.componentJSON = componentJSON
    self.actionType = actionType
    self.localExecutionStatus = localExecutionStatus
    self.pendingCount = pendingCount
  }
}

@Model
final class LocalTask {
  @Attribute(.unique) var id: String
  var workOrderId: String
  var title: String
  var responseType: String
  var required: Bool
  var optionsJSON: String
  var requiresPhoto: Bool
  var photoCategory: String?
  var orderIndex: Int
  var templateVersion: Int
  var workOrder: LocalWorkOrder?

  init(
    id: String,
    workOrderId: String,
    title: String,
    responseType: String,
    required: Bool,
    optionsJSON: String,
    requiresPhoto: Bool,
    photoCategory: String? = nil,
    orderIndex: Int,
    templateVersion: Int,
    workOrder: LocalWorkOrder? = nil
  ) {
    self.id = id
    self.workOrderId = workOrderId
    self.title = title
    self.responseType = responseType
    self.required = required
    self.optionsJSON = optionsJSON
    self.requiresPhoto = requiresPhoto
    self.photoCategory = photoCategory
    self.orderIndex = orderIndex
    self.templateVersion = templateVersion
    self.workOrder = workOrder
  }
}

@Model
final class LocalResponse {
  @Attribute(.unique) var id: String
  var workOrderTaskId: String
  var deviceId: String?
  var responseJSON: String
  var notes: String?
  var completedAt: String
  var workOrder: LocalWorkOrder?

  init(
    id: String,
    workOrderTaskId: String,
    deviceId: String? = nil,
    responseJSON: String,
    notes: String? = nil,
    completedAt: String,
    workOrder: LocalWorkOrder? = nil
  ) {
    self.id = id
    self.workOrderTaskId = workOrderTaskId
    self.deviceId = deviceId
    self.responseJSON = responseJSON
    self.notes = notes
    self.completedAt = completedAt
    self.workOrder = workOrder
  }
}

@Model
final class LocalMaterial {
  @Attribute(.unique) var id: String
  var componentId: String?
  var sapPartCode: String?
  var actionType: String?
  /// Server `description` field; `@Model` forbids a property named `description`.
  var materialDescription: String
  var quantity: Double
  var unit: String?
  var observation: String?
  var workOrder: LocalWorkOrder?

  init(
    id: String,
    componentId: String? = nil,
    sapPartCode: String? = nil,
    actionType: String? = nil,
    materialDescription: String,
    quantity: Double,
    unit: String? = nil,
    observation: String? = nil,
    workOrder: LocalWorkOrder? = nil
  ) {
    self.id = id
    self.componentId = componentId
    self.sapPartCode = sapPartCode
    self.actionType = actionType
    self.materialDescription = materialDescription
    self.quantity = quantity
    self.unit = unit
    self.observation = observation
    self.workOrder = workOrder
  }
}

@Model
final class LocalAttachmentMeta {
  @Attribute(.unique) var id: String
  var workOrderTaskId: String?
  var fileUrl: String
  var category: String?
  var r2Key: String?
  var contentType: String?
  var fileSize: Int?
  var checksum: String?
  var confirmedAt: String
  var workOrder: LocalWorkOrder?

  init(
    id: String,
    workOrderTaskId: String? = nil,
    fileUrl: String,
    category: String? = nil,
    r2Key: String? = nil,
    contentType: String? = nil,
    fileSize: Int? = nil,
    checksum: String? = nil,
    confirmedAt: String,
    workOrder: LocalWorkOrder? = nil
  ) {
    self.id = id
    self.workOrderTaskId = workOrderTaskId
    self.fileUrl = fileUrl
    self.category = category
    self.r2Key = r2Key
    self.contentType = contentType
    self.fileSize = fileSize
    self.checksum = checksum
    self.confirmedAt = confirmedAt
    self.workOrder = workOrder
  }
}

@Model
final class LocalPendingMutation {
  @Attribute(.unique) var mutationId: String
  var workOrderId: String
  var baseRevision: Int
  var type: String
  var occurredAt: String
  var payloadJSON: String
  var state: String
  var sortIndex: Int
  var workOrder: LocalWorkOrder?

  init(
    mutationId: String,
    workOrderId: String,
    baseRevision: Int,
    type: String,
    occurredAt: String,
    payloadJSON: String,
    state: String = LocalMutationState.queued.rawValue,
    sortIndex: Int,
    workOrder: LocalWorkOrder? = nil
  ) {
    self.mutationId = mutationId
    self.workOrderId = workOrderId
    self.baseRevision = baseRevision
    self.type = type
    self.occurredAt = occurredAt
    self.payloadJSON = payloadJSON
    self.state = state
    self.sortIndex = sortIndex
    self.workOrder = workOrder
  }
}

@Model
final class LocalUpload {
  @Attribute(.unique) var uploadId: String
  var workOrderId: String
  var taskId: String?
  var kind: String
  var localFilePath: String
  var contentType: String
  var fileSize: Int
  var checksum: String
  var remoteAttachmentId: String?
  var state: String
  var category: String?
  var signerName: String?
  var signerTitle: String?
  var workOrder: LocalWorkOrder?

  init(
    uploadId: String,
    workOrderId: String,
    taskId: String? = nil,
    kind: String,
    localFilePath: String,
    contentType: String,
    fileSize: Int,
    checksum: String,
    remoteAttachmentId: String? = nil,
    state: String = LocalUploadState.pendingPrepare.rawValue,
    category: String? = nil,
    signerName: String? = nil,
    signerTitle: String? = nil,
    workOrder: LocalWorkOrder? = nil
  ) {
    self.uploadId = uploadId
    self.workOrderId = workOrderId
    self.taskId = taskId
    self.kind = kind
    self.localFilePath = localFilePath
    self.contentType = contentType
    self.fileSize = fileSize
    self.checksum = checksum
    self.remoteAttachmentId = remoteAttachmentId
    self.state = state
    self.category = category
    self.signerName = signerName
    self.signerTitle = signerTitle
    self.workOrder = workOrder
  }
}

@Model
final class LocalSyncState {
  @Attribute(.unique) var id: String
  var cursor: Int
  var lastSyncAt: Date?
  var lastError: String?

  init(
    id: String = "default",
    cursor: Int = 0,
    lastSyncAt: Date? = nil,
    lastError: String? = nil
  ) {
    self.id = id
    self.cursor = cursor
    self.lastSyncAt = lastSyncAt
    self.lastError = lastError
  }
}
