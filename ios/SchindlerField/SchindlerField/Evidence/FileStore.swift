import Foundation

protocol FileStoring: Sendable {
  func evidenceDirectory() throws -> URL
  func writeEvidence(data: Data, suggestedName: String) throws -> URL
  func deleteIfExists(at url: URL) throws
  func fileExists(at url: URL) -> Bool
  func availableBytes() throws -> Int64
  func clearAllEvidence() throws
}

enum FileStoreError: Error, Equatable, Sendable {
  case insufficientSpace(needed: Int64, available: Int64)
  case writeFailed(String)
  case directoryUnavailable
}

struct FileStore: FileStoring, @unchecked Sendable {
  /// Minimum free space buffer beyond the file size (5 MiB).
  static let freeSpaceBuffer: Int64 = 5 * 1024 * 1024
  static let maxEvidenceBytes: Int64 = 15 * 1024 * 1024

  // FileManager is not Sendable; FileStore only uses it for local file IO.
  private let fileManager: FileManager
  private let rootURL: URL?

  init(fileManager: FileManager = .default, rootURL: URL? = nil) {
    self.fileManager = fileManager
    self.rootURL = rootURL
  }

  func evidenceDirectory() throws -> URL {
    let base: URL
    if let rootURL {
      base = rootURL
    } else {
      guard let support = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
        throw FileStoreError.directoryUnavailable
      }
      base = support.appendingPathComponent("SchindlerField/Evidence", isDirectory: true)
    }
    if !fileManager.fileExists(atPath: base.path) {
      try fileManager.createDirectory(at: base, withIntermediateDirectories: true)
    }
    return base
  }

  func writeEvidence(data: Data, suggestedName: String) throws -> URL {
    let needed = Int64(data.count) + Self.freeSpaceBuffer
    let available = try availableBytes()
    guard available >= needed else {
      throw FileStoreError.insufficientSpace(needed: needed, available: available)
    }
    guard Int64(data.count) <= Self.maxEvidenceBytes else {
      throw FileStoreError.writeFailed("File exceeds 15 MiB limit")
    }

    let directory = try evidenceDirectory()
    let safeName = suggestedName.replacingOccurrences(of: "/", with: "_")
    let url = directory.appendingPathComponent(safeName)
    do {
      try data.write(to: url, options: .atomic)
    } catch {
      throw FileStoreError.writeFailed(error.localizedDescription)
    }
    return url
  }

  func deleteIfExists(at url: URL) throws {
    guard fileManager.fileExists(atPath: url.path) else { return }
    try fileManager.removeItem(at: url)
  }

  func clearAllEvidence() throws {
    let directory = try evidenceDirectory()
    let contents = try fileManager.contentsOfDirectory(
      at: directory,
      includingPropertiesForKeys: nil,
      options: [.skipsHiddenFiles]
    )
    for url in contents {
      try fileManager.removeItem(at: url)
    }
  }

  func fileExists(at url: URL) -> Bool {
    fileManager.fileExists(atPath: url.path)
  }

  func availableBytes() throws -> Int64 {
    let directory = try evidenceDirectory()
    let values = try directory.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
    if let capacity = values.volumeAvailableCapacityForImportantUsage {
      return capacity
    }
    let attrs = try fileManager.attributesOfFileSystem(forPath: directory.path)
    if let free = attrs[.systemFreeSize] as? NSNumber {
      return free.int64Value
    }
    return .max
  }
}
