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

  @discardableResult
  func uploadPhoto(
    order: LocalWorkOrder,
    taskId: String?,
    category: String,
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
    return try await runUpload(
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

    return try await runUpload(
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

  private func runUpload(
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

    let prepareBody = PrepareUploadBody(
      workOrderId: order.id,
      taskId: taskId,
      category: category,
      kind: kind,
      contentType: contentType,
      fileSize: data.count,
      checksum: checksum
    )
    let prepared = try await client.request(
      MobileDTO.PreparedUpload.self,
      method: "POST",
      path: "api/mobile/v1/uploads/prepare",
      queryItems: [],
      body: prepareBody,
      authenticated: true
    )

    let local = LocalUpload(
      uploadId: prepared.uploadId,
      workOrderId: order.id,
      taskId: taskId,
      kind: kind,
      localFilePath: fileURL.path,
      contentType: contentType,
      fileSize: data.count,
      checksum: checksum,
      state: LocalUploadState.prepared.rawValue,
      workOrder: order
    )
    context.insert(local)
    try context.save()

    do {
      try await uploader.put(
        url: prepared.uploadUrl,
        headers: prepared.requiredHeaders,
        body: data
      )
    } catch {
      local.state = LocalUploadState.failed.rawValue
      try context.save()
      throw UploadPipelineError.putFailed
    }

    local.state = LocalUploadState.uploaded.rawValue
    try context.save()

    let confirm = try await client.request(
      MobileDTO.UploadConfirmation.self,
      method: "POST",
      path: "api/mobile/v1/uploads/confirm",
      queryItems: [],
      body: ConfirmUploadBody(workOrderId: order.id, uploadId: prepared.uploadId),
      authenticated: true
    )
    local.state = LocalUploadState.confirmed.rawValue
    local.remoteAttachmentId = confirm.attachmentId ?? confirm.signatureId
    try context.save()

    if kind == "PHOTO" {
      let attachmentId = confirm.attachmentId ?? prepared.uploadId
      _ = try executionStore.enqueueRegisterAttachment(
        order: order,
        attachmentId: attachmentId,
        taskId: taskId,
        category: category
      )
    } else {
      _ = try executionStore.enqueueSaveSignature(
        order: order,
        uploadId: prepared.uploadId,
        signerName: signerName ?? "",
        signerTitle: signerTitle
      )
    }

    try fileStore.deleteIfExists(at: fileURL)
    local.localFilePath = ""
    try context.save()
    return local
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
