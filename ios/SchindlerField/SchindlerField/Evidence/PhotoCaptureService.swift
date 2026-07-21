import Foundation
import ImageIO
import UniformTypeIdentifiers

enum PhotoCaptureError: Error, Equatable, Sendable {
  case unsupportedContentType(String)
  case compressionFailed
  case insufficientSpace(String)
  case emptyImage
}

struct PhotoCaptureService: Sendable {
  static let allowedContentTypes: Set<String> = [
    "image/jpeg",
    "image/heic",
    "image/png",
  ]
  static let maxBytes = 15 * 1024 * 1024

  private let fileStore: any FileStoring

  init(fileStore: any FileStoring = FileStore()) {
    self.fileStore = fileStore
  }

  /// Compresses image data to JPEG when possible, enforcing the 15 MiB limit.
  func prepareJPEGData(from original: Data, sourceContentType: String = "image/jpeg") throws -> (data: Data, contentType: String) {
    let normalized = sourceContentType.lowercased()
    guard Self.allowedContentTypes.contains(normalized) || normalized == "image/jpg" else {
      throw PhotoCaptureError.unsupportedContentType(sourceContentType)
    }

    if normalized == "image/jpeg" || normalized == "image/jpg", original.count <= Self.maxBytes {
      return (original, "image/jpeg")
    }

    guard let jpeg = Self.reencodeJPEG(original, maxBytes: Self.maxBytes) else {
      throw PhotoCaptureError.compressionFailed
    }
    return (jpeg, "image/jpeg")
  }

  func persistPhoto(_ data: Data, contentType: String, workOrderId: String, taskId: String?) throws -> URL {
    do {
      let name = "\(workOrderId)_\(taskId ?? "photo")_\(UUID().uuidString.lowercased()).jpg"
      return try fileStore.writeEvidence(data: data, suggestedName: name)
    } catch let error as FileStoreError {
      if case let .insufficientSpace(needed, available) = error {
        throw PhotoCaptureError.insufficientSpace(
          "Espacio insuficiente (necesita \(needed) bytes, disponible \(available))."
        )
      }
      throw error
    }
  }

  private static func reencodeJPEG(_ data: Data, maxBytes: Int) -> Data? {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
    var quality: CGFloat = 0.9
    while quality >= 0.3 {
      let mutable = NSMutableData()
      guard let destination = CGImageDestinationCreateWithData(
        mutable,
        UTType.jpeg.identifier as CFString,
        1,
        nil
      ) else {
        return nil
      }
      let options: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: quality]
      CGImageDestinationAddImageFromSource(destination, source, 0, options as CFDictionary)
      guard CGImageDestinationFinalize(destination) else { return nil }
      let encoded = mutable as Data
      if encoded.count <= maxBytes {
        return encoded
      }
      quality -= 0.15
    }
    return nil
  }
}
