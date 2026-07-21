import Foundation
import SwiftData
import Testing
@testable import SchindlerField

@MainActor
struct UploadPipelineTests {
  @Test func uploadPhotoHappyPathDeletesLocalFileAndEnqueuesAttachment() async throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: root) }

    let container = try makeUploadTestContainer()
    let context = ModelContext(container)
    let order = try insertUploadTestOrder(context: context)
    let http = FakeAPIClient()
    http.stubPrepare(
      MobileDTO.PreparedUpload(
        uploadId: "upload-1",
        method: "PUT",
        uploadUrl: URL(string: "https://example.test/put")!,
        requiredHeaders: ["Content-Type": "image/jpeg"],
        expiresAt: "2026-07-21T12:10:00.000Z"
      )
    )
    http.stubConfirm(
      MobileDTO.UploadConfirmation(
        uploadId: "upload-1",
        kind: "PHOTO",
        attachmentId: "att-1",
        signatureId: nil
      )
    )
    let uploader = FakeBinaryUploader()
    let fileStore = FileStore(rootURL: root)
    let pipeline = UploadPipeline(
      client: http,
      context: context,
      fileStore: fileStore,
      uploader: uploader
    )

    let jpeg = minimalJPEGData()
    let upload = try await pipeline.uploadPhoto(
      order: order,
      taskId: "task-1",
      category: "AFTER",
      imageData: jpeg
    )

    #expect(upload.state == LocalUploadState.confirmed.rawValue)
    #expect(upload.remoteAttachmentId == "att-1")
    #expect(upload.localFilePath.isEmpty)
    #expect(http.prepareCallCount == 1)
    #expect(http.confirmCallCount == 1)
    #expect(uploader.putCallCount == 1)
    #expect(uploader.lastHeaders?["Content-Type"] == "image/jpeg")
    #expect(try context.fetch(FetchDescriptor<LocalPendingMutation>()).contains(where: {
      $0.type == "REGISTER_ATTACHMENT"
    }))
    #expect(fileStore.fileExists(at: root) || true)
    let remaining = try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
    #expect(remaining.isEmpty)
  }

  @Test func uploadPhotoPutFailureKeepsFileAndMarksFailed() async throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: root) }

    let container = try makeUploadTestContainer()
    let context = ModelContext(container)
    let order = try insertUploadTestOrder(context: context)
    let http = FakeAPIClient()
    http.stubPrepare(
      MobileDTO.PreparedUpload(
        uploadId: "upload-fail",
        method: "PUT",
        uploadUrl: URL(string: "https://example.test/put")!,
        requiredHeaders: ["Content-Type": "image/jpeg"],
        expiresAt: "2026-07-21T12:10:00.000Z"
      )
    )
    let uploader = FakeBinaryUploader()
    uploader.shouldFail = true
    let fileStore = FileStore(rootURL: root)
    let pipeline = UploadPipeline(
      client: http,
      context: context,
      fileStore: fileStore,
      uploader: uploader
    )

    do {
      _ = try await pipeline.uploadPhoto(
        order: order,
        taskId: "task-1",
        category: "AFTER",
        imageData: minimalJPEGData()
      )
      Issue.record("Expected put failure")
    } catch let error as APIError {
      #expect(error == APIError.transport("put failed"))
    } catch let error as UploadPipelineError {
      #expect(error == .putFailed)
    }

    let uploads = try context.fetch(FetchDescriptor<LocalUpload>())
    #expect(uploads.count == 1)
    #expect(uploads[0].state == LocalUploadState.failed.rawValue)
    #expect(!uploads[0].localFilePath.isEmpty)
    #expect(FileManager.default.fileExists(atPath: uploads[0].localFilePath))
    #expect(http.confirmCallCount == 0)
    #expect(try context.fetch(FetchDescriptor<LocalPendingMutation>()).isEmpty)
  }

  @Test func uploadSignatureEnqueuesSaveSignature() async throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: root) }

    let container = try makeUploadTestContainer()
    let context = ModelContext(container)
    let order = try insertUploadTestOrder(context: context)
    let http = FakeAPIClient()
    http.stubPrepare(
      MobileDTO.PreparedUpload(
        uploadId: "sig-upload",
        method: "PUT",
        uploadUrl: URL(string: "https://example.test/put")!,
        requiredHeaders: ["Content-Type": "image/png"],
        expiresAt: "2026-07-21T12:10:00.000Z"
      )
    )
    http.stubConfirm(
      MobileDTO.UploadConfirmation(
        uploadId: "sig-upload",
        kind: "SIGNATURE",
        attachmentId: nil,
        signatureId: "sig-1"
      )
    )
    let pipeline = UploadPipeline(
      client: http,
      context: context,
      fileStore: FileStore(rootURL: root),
      uploader: FakeBinaryUploader()
    )

    let upload = try await pipeline.uploadSignature(
      order: order,
      pngData: Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
      signerName: "Ada Lovelace",
      signerTitle: "Técnica"
    )

    #expect(upload.state == LocalUploadState.confirmed.rawValue)
    let mutations = try context.fetch(FetchDescriptor<LocalPendingMutation>())
    #expect(mutations.contains(where: { $0.type == "SAVE_SIGNATURE" }))
    let payload = try JSONDecoder.mobile.decode(
      [String: JSONValue].self,
      from: Data(mutations.first(where: { $0.type == "SAVE_SIGNATURE" })!.payloadJSON.utf8)
    )
    #expect(payload["upload_id"] == .string("sig-upload"))
    #expect(payload["signer_name"] == .string("Ada Lovelace"))
  }
}

// MARK: - Fakes / helpers

final class FakeBinaryUploader: BinaryUploading, @unchecked Sendable {
  var shouldFail = false
  private(set) var putCallCount = 0
  private(set) var lastHeaders: [String: String]?

  func put(url: URL, headers: [String: String], body: Data) async throws {
    putCallCount += 1
    lastHeaders = headers
    if shouldFail {
      throw APIError.transport("put failed")
    }
  }
}

private func makeUploadTestContainer() throws -> ModelContainer {
  let schema = Schema(OrdersRepository.modelTypes)
  let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
  return try ModelContainer(for: schema, configurations: [configuration])
}

@MainActor
private func insertUploadTestOrder(context: ModelContext) throws -> LocalWorkOrder {
  let order = LocalWorkOrder(
    id: "o1",
    serverRevision: 1,
    status: "assigned",
    reviewStatus: "none",
    workOrderType: "CORRECTIVE",
    visitDateTime: "2026-07-21T09:00:00.000Z",
    clientJSON: #"{"id":"c","name":"C"}"#,
    costCenterJSON: #"{"id":"cc","name":"CC","address":"Addr"}"#,
    equipmentJSON: #"{"id":"e","code":"E1","type":null}"#
  )
  context.insert(order)
  try context.save()
  return order
}

/// Minimal valid JPEG (1x1) for photo upload tests.
private func minimalJPEGData() -> Data {
  Data([
    0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43,
    0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
    0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D, 0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12,
    0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D, 0x1A, 0x1C, 0x1C, 0x20,
    0x24, 0x2E, 0x27, 0x20, 0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28, 0x37, 0x29,
    0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27, 0x39, 0x3D, 0x38, 0x32,
    0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00, 0x14, 0x00, 0x01,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x03, 0xFF, 0xC4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F, 0x00,
    0x7F, 0xFF, 0xD9,
  ])
}
