import CryptoKit
import Foundation
import SwiftData

protocol BinaryUploading: Sendable {
  func put(url: URL, headers: [String: String], body: Data) async throws
}

struct URLSessionBinaryUploader: BinaryUploading {
  var session: URLSession = .shared

  func put(url: URL, headers: [String: String], body: Data) async throws {
    var request = URLRequest(url: url)
    request.httpMethod = "PUT"
    request.timeoutInterval = 60
    request.httpBody = body
    for (key, value) in headers {
      request.setValue(value, forHTTPHeaderField: key)
    }
    let (_, response): (Data, URLResponse)
    do {
      (_, response) = try await session.data(for: request)
    } catch {
      throw APIError.transport(error.localizedDescription)
    }
    guard let http = response as? HTTPURLResponse else {
      throw APIError.invalidResponse
    }
    guard (200..<300).contains(http.statusCode) else {
      throw APIError.http(statusCode: http.statusCode, code: nil, message: "Upload PUT failed")
    }
  }
}

enum UploadPipelineError: Error, Equatable, Sendable {
  case emptySignerName
  case missingOrder
  case encodingFailed
  case putFailed
  case missingLocalFile
}

@MainActor
final class UploadPipeline {
  private let client: any APIRequesting
  private let uploader: any BinaryUploading
  private let fileStore: any FileStoring
  private let photoCapture: PhotoCaptureService
  private let context: ModelContext
  private let executionStore: ExecutionStore

  init(
    client: any APIRequesting,
    context: ModelContext,
    executionStore: ExecutionStore? = nil,
    fileStore: any FileStoring = FileStore(),
    uploader: any BinaryUploading = URLSessionBinaryUploader(),
    photoCapture: PhotoCaptureService? = nil
  ) {
    self.client = client
    self.context = context
    self.fileStore = fileStore
    self.uploader = uploader
    self.photoCapture = photoCapture ?? PhotoCaptureService(fileStore: fileStore)
    self.executionStore = executionStore ?? ExecutionStore(context: context)
  }

  /// Persists the photo locally first. Syncs when online; stays queued offline.
  @discardableResult
  func uploadPhoto(
    order: LocalWorkOrder,
    taskId: String?,
    category: String?,
    imageData: Data,
    sourceContentType: String = "image/jpeg"
  ) async throws -> LocalUpload {
    let prepared = try photoCapture.prepareJPEGData(from: imageData, sourceContentType: sourceContentType)
    let fileURL = try photoCapture.persistPhoto(
      prepared.data,
      contentType: prepared.contentType,
      workOrderId: order.id,
      taskId: taskId
    )
    return try await enqueueLocalUpload(
      order: order,
      taskId: taskId,
      category: category,
      kind: "PHOTO",
      contentType: prepared.contentType,
      fileURL: fileURL,
      signerName: nil,
      signerTitle: nil
    )
  }

  /// Persists the signature locally first. Syncs when online; stays queued offline.
  @discardableResult
  func uploadSignature(
    order: LocalWorkOrder,
    pngData: Data,
    signerName: String,
    signerTitle: String?
  ) async throws -> LocalUpload {
    let trimmed = signerName.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { throw UploadPipelineError.emptySignerName }

    let fileURL: URL
    do {
      fileURL = try fileStore.writeEvidence(
        data: pngData,
        suggestedName: "\(order.id)_signature_\(UUID().uuidString.lowercased()).png"
      )
    } catch let error as FileStoreError {
      if case let .insufficientSpace(needed, available) = error {
        throw PhotoCaptureError.insufficientSpace(
          "Espacio insuficiente (necesita \(needed) bytes, disponible \(available))."
        )
      }
      throw error
    }

    return try await enqueueLocalUpload(
      order: order,
      taskId: nil,
      category: nil,
      kind: "SIGNATURE",
      contentType: "image/png",
      fileURL: fileURL,
      signerName: trimmed,
      signerTitle: signerTitle
    )
  }

  /// Resumes LocalUpload rows that still have a local file (never deletes without confirm).
  func flushPendingUploads() async throws {
    let uploads = try fetchResumableUploads()
    for upload in uploads {
      try await resumeUpload(upload)
    }
  }

  private func enqueueLocalUpload(
    order: LocalWorkOrder,
    taskId: String?,
    category: String?,
    kind: String,
    contentType: String,
    fileURL: URL,
    signerName: String?,
    signerTitle: String?
  ) async throws -> LocalUpload {
    let data = try Data(contentsOf: fileURL)
    let checksum = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    let localId = "local-\(UUID().uuidString.lowercased())"

    let local = LocalUpload(
      uploadId: localId,
      workOrderId: order.id,
      taskId: taskId,
      kind: kind,
      localFilePath: fileURL.path,
      contentType: contentType,
      fileSize: data.count,
      checksum: checksum,
      state: LocalUploadState.pendingPrepare.rawValue,
      category: category,
      signerName: signerName,
      signerTitle: signerTitle,
      workOrder: order
    )
    context.insert(local)
    try context.save()

    do {
      try await resumeUpload(local)
    } catch let error as APIError {
      if case .transport = error {
        // Offline: keep pendingPrepare / failed for flushPendingUploads.
        return local
      }
      throw error
    }

    return local
  }

  private func resumeUpload(_ upload: LocalUpload) async throws {
    guard !upload.localFilePath.isEmpty else { return }
    let fileURL = URL(fileURLWithPath: upload.localFilePath)
    guard FileManager.default.fileExists(atPath: fileURL.path) else {
      throw UploadPipelineError.missingLocalFile
    }

    let order = try resolveOrder(for: upload)
    let data = try Data(contentsOf: fileURL)

    if upload.state == LocalUploadState.uploaded.rawValue {
      try await confirmAndFinalize(upload: upload, order: order, fileURL: fileURL)
      return
    }

    if upload.state == LocalUploadState.confirmed.rawValue {
      return
    }

    let checksum =
      upload.checksum.isEmpty
      ? SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
      : upload.checksum
    upload.checksum = checksum
    upload.fileSize = data.count
    if upload.contentType.isEmpty {
      upload.contentType = upload.kind.uppercased() == "SIGNATURE" ? "image/png" : "image/jpeg"
    }

    let prepared = try await prepareUpload(
      workOrderId: order.id,
      taskId: upload.taskId,
      category: upload.category,
      kind: upload.kind,
      contentType: upload.contentType,
      fileSize: data.count,
      checksum: checksum
    )
    upload.uploadId = prepared.uploadId
    upload.state = LocalUploadState.prepared.rawValue
    try context.save()

    try await putBinary(prepared: prepared, data: data, upload: upload)
    try await confirmAndFinalize(upload: upload, order: order, fileURL: fileURL)
  }

  private func fetchResumableUploads() throws -> [LocalUpload] {
    let prepared = LocalUploadState.prepared.rawValue
    let uploaded = LocalUploadState.uploaded.rawValue
    let failed = LocalUploadState.failed.rawValue
    let pendingPrepare = LocalUploadState.pendingPrepare.rawValue
    let descriptor = FetchDescriptor<LocalUpload>(
      predicate: #Predicate { upload in
        !upload.localFilePath.isEmpty
          && (upload.state == prepared
            || upload.state == uploaded
            || upload.state == failed
            || upload.state == pendingPrepare)
      }
    )
    return try context.fetch(descriptor)
  }

  private func prepareUpload(
    workOrderId: String,
    taskId: String?,
    category: String?,
    kind: String,
    contentType: String,
    fileSize: Int,
    checksum: String
  ) async throws -> MobileDTO.PreparedUpload {
    let prepareBody = PrepareUploadBody(
      workOrderId: workOrderId,
      taskId: taskId,
      category: category,
      kind: kind,
      contentType: contentType,
      fileSize: fileSize,
      checksum: checksum
    )
    return try await client.request(
      MobileDTO.PreparedUpload.self,
      method: "POST",
      path: "api/mobile/v1/uploads/prepare",
      queryItems: [],
      body: prepareBody,
      authenticated: true
    )
  }

  private func putBinary(
    prepared: MobileDTO.PreparedUpload,
    data: Data,
    upload: LocalUpload
  ) async throws {
    do {
      try await uploader.put(
        url: prepared.uploadUrl,
        headers: prepared.requiredHeaders,
        body: data
      )
    } catch let error as APIError {
      upload.state = LocalUploadState.failed.rawValue
      try context.save()
      if case .transport = error {
        throw error
      }
      throw UploadPipelineError.putFailed
    } catch {
      upload.state = LocalUploadState.failed.rawValue
      try context.save()
      throw UploadPipelineError.putFailed
    }
    upload.state = LocalUploadState.uploaded.rawValue
    try context.save()
  }

  private func confirmAndFinalize(
    upload: LocalUpload,
    order: LocalWorkOrder,
    fileURL: URL
  ) async throws {
    let confirm = try await client.request(
      MobileDTO.UploadConfirmation.self,
      method: "POST",
      path: "api/mobile/v1/uploads/confirm",
      queryItems: [],
      body: ConfirmUploadBody(workOrderId: order.id, uploadId: upload.uploadId),
      authenticated: true
    )
    upload.state = LocalUploadState.confirmed.rawValue
    upload.remoteAttachmentId = confirm.attachmentId ?? confirm.signatureId
    try context.save()

    try enqueueAfterConfirm(upload: upload, order: order, confirm: confirm)

    try fileStore.deleteIfExists(at: fileURL)
    upload.localFilePath = ""
    try context.save()
  }

  private func enqueueAfterConfirm(
    upload: LocalUpload,
    order: LocalWorkOrder,
    confirm: MobileDTO.UploadConfirmation
  ) throws {
    if upload.kind.uppercased() == "PHOTO" {
      let attachmentId = confirm.attachmentId ?? upload.uploadId
      _ = try executionStore.enqueueRegisterAttachment(
        order: order,
        attachmentId: attachmentId,
        taskId: upload.taskId,
        category: upload.category
      )
    } else {
      _ = try executionStore.enqueueSaveSignature(
        order: order,
        uploadId: upload.uploadId,
        signerName: upload.signerName ?? "",
        signerTitle: upload.signerTitle
      )
    }
  }

  private func resolveOrder(for upload: LocalUpload) throws -> LocalWorkOrder {
    if let order = upload.workOrder {
      return order
    }
    let targetID = upload.workOrderId
    var descriptor = FetchDescriptor<LocalWorkOrder>(
      predicate: #Predicate { $0.id == targetID }
    )
    descriptor.fetchLimit = 1
    guard let order = try context.fetch(descriptor).first else {
      throw UploadPipelineError.missingOrder
    }
    return order
  }
}

private struct PrepareUploadBody: Encodable, Sendable {
  var workOrderId: String
  var taskId: String?
  var category: String?
  var kind: String
  var contentType: String
  var fileSize: Int
  var checksum: String
}

private struct ConfirmUploadBody: Encodable, Sendable {
  var workOrderId: String
  var uploadId: String
}
