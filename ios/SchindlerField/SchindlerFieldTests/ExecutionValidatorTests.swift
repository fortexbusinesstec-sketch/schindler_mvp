import Foundation
import SwiftData
import Testing
@testable import SchindlerField

@MainActor
struct ExecutionValidatorTests {
  @Test func completeRequiresSignatureAndRequiredTasks() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)

    let incomplete = LocalWorkOrder.fixture(
      context: context,
      requiredTasks: 1,
      requiresPhoto: true,
      hasResponse: false,
      hasPhoto: false,
      hasSignature: false,
      hasStartLocation: true
    )
    #expect(ExecutionValidator().validateCompletion(incomplete).isEmpty == false)
    #expect(ExecutionValidator().canComplete(incomplete) == false)

    let complete = LocalWorkOrder.fixture(
      context: context,
      requiredTasks: 1,
      requiresPhoto: true,
      hasResponse: true,
      hasPhoto: true,
      hasSignature: true,
      hasStartLocation: true
    )
    #expect(ExecutionValidator().validateCompletion(complete).isEmpty)
    #expect(ExecutionValidator().canComplete(complete))
  }

  @Test func completeRequiresPhotoOnlyWhenTaskRequiresPhoto() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)

    let withoutPhotoRequirement = LocalWorkOrder.fixture(
      context: context,
      requiredTasks: 1,
      requiresPhoto: false,
      hasResponse: true,
      hasPhoto: false,
      hasSignature: true,
      hasStartLocation: true
    )
    #expect(ExecutionValidator().validateCompletion(withoutPhotoRequirement).isEmpty)

    let missingRequiredPhoto = LocalWorkOrder.fixture(
      context: context,
      requiredTasks: 1,
      requiresPhoto: true,
      hasResponse: true,
      hasPhoto: false,
      hasSignature: true,
      hasStartLocation: true
    )
    let issues = ExecutionValidator().validateCompletion(missingRequiredPhoto)
    #expect(issues.contains(where: { $0.code == "missing_photo" }))
  }

  @Test func completeRejectsNonPositiveMaterialQuantity() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = LocalWorkOrder.fixture(
      context: context,
      requiredTasks: 1,
      requiresPhoto: false,
      hasResponse: true,
      hasPhoto: false,
      hasSignature: true,
      hasStartLocation: true,
      materialQuantity: 0
    )
    let issues = ExecutionValidator().validateCompletion(order)
    #expect(issues.contains(where: { $0.code == "invalid_quantity" }))
  }

  @Test func completeRequiresGpsOrJustification() throws {
    let container = try makeInMemoryContainer()
    let context = ModelContext(container)
    let order = LocalWorkOrder.fixture(
      context: context,
      requiredTasks: 1,
      requiresPhoto: false,
      hasResponse: true,
      hasPhoto: false,
      hasSignature: true,
      hasStartLocation: false
    )
    let issues = ExecutionValidator().validateCompletion(order)
    #expect(issues.contains(where: { $0.code == "missing_location" }))
  }
}

// MARK: - Fixtures

extension LocalWorkOrder {
  @MainActor
  static func fixture(
    context: ModelContext,
    id: String = UUID().uuidString.lowercased(),
    requiredTasks: Int,
    requiresPhoto: Bool = false,
    hasResponse: Bool,
    hasPhoto: Bool,
    hasSignature: Bool,
    hasStartLocation: Bool,
    materialQuantity: Double? = nil
  ) -> LocalWorkOrder {
    let order = LocalWorkOrder(
      id: id,
      serverRevision: 1,
      status: "assigned",
      reviewStatus: "none",
      workOrderType: "CORRECTIVE",
      visitDateTime: "2026-07-21T09:00:00.000Z",
      clientJSON: #"{"id":"c","name":"C"}"#,
      costCenterJSON: #"{"id":"cc","name":"CC","address":"Addr"}"#,
      equipmentJSON: #"{"id":"e","code":"E1","type":null}"#,
      localExecutionStatus: LocalExecutionStatus.inProgress.rawValue
    )
    context.insert(order)

    for index in 0..<requiredTasks {
      let taskID = "\(id)-task-\(index)"
      let task = LocalTask(
        id: taskID,
        workOrderId: id,
        title: "Task \(index)",
        responseType: "TEXT",
        required: true,
        optionsJSON: "[]",
        requiresPhoto: requiresPhoto,
        photoCategory: requiresPhoto ? "AFTER" : nil,
        orderIndex: index,
        templateVersion: 1,
        workOrder: order
      )
      context.insert(task)

      if hasResponse {
        let response = LocalResponse(
          id: "\(id)-response-\(index)",
          workOrderTaskId: taskID,
          responseJSON: #""ok""#,
          notes: nil,
          completedAt: "2026-07-21T10:00:00.000Z",
          workOrder: order
        )
        context.insert(response)
      }

      if hasPhoto, requiresPhoto {
        let attachment = LocalAttachmentMeta(
          id: "\(id)-photo-\(index)",
          workOrderTaskId: taskID,
          fileUrl: "file://local/\(id)-photo-\(index).jpg",
          category: "AFTER",
          confirmedAt: "2026-07-21T10:05:00.000Z",
          workOrder: order
        )
        context.insert(attachment)
      }
    }

    if let materialQuantity {
      let material = LocalMaterial(
        id: "\(id)-material",
        materialDescription: "Cable",
        quantity: materialQuantity,
        unit: "m",
        workOrder: order
      )
      context.insert(material)
    }

    if hasSignature {
      let upload = LocalUpload(
        uploadId: "\(id)-signature-upload",
        workOrderId: id,
        kind: "signature",
        localFilePath: "/tmp/\(id)-signature.png",
        contentType: "image/png",
        fileSize: 128,
        checksum: "abc",
        state: LocalUploadState.uploaded.rawValue,
        workOrder: order
      )
      context.insert(upload)

      let payload: [String: JSONValue] = [
        "upload_id": .string(upload.uploadId),
        "signer_name": .string("Ada Lovelace"),
        "signer_title": .string("Supervisor"),
      ]
      let data = try! JSONEncoder.mobile.encode(payload)
      let mutation = LocalPendingMutation(
        mutationId: UUID().uuidString.lowercased(),
        workOrderId: id,
        baseRevision: order.serverRevision,
        type: "SAVE_SIGNATURE",
        occurredAt: "2026-07-21T10:10:00.000Z",
        payloadJSON: String(data: data, encoding: .utf8)!,
        state: LocalMutationState.queued.rawValue,
        sortIndex: 0,
        workOrder: order
      )
      context.insert(mutation)
    }

    if hasStartLocation {
      let payload: [String: JSONValue] = [
        "latitude": .number(4.65),
        "longitude": .number(-74.05),
        "accuracy_meters": .number(12),
      ]
      let data = try! JSONEncoder.mobile.encode(payload)
      let mutation = LocalPendingMutation(
        mutationId: UUID().uuidString.lowercased(),
        workOrderId: id,
        baseRevision: order.serverRevision,
        type: "START_ORDER",
        occurredAt: "2026-07-21T09:05:00.000Z",
        payloadJSON: String(data: data, encoding: .utf8)!,
        state: LocalMutationState.queued.rawValue,
        sortIndex: 1,
        workOrder: order
      )
      context.insert(mutation)
    }

    try! context.save()
    return order
  }
}

private func makeInMemoryContainer() throws -> ModelContainer {
  let schema = Schema(OrdersRepository.modelTypes)
  let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
  return try ModelContainer(for: schema, configurations: [configuration])
}
