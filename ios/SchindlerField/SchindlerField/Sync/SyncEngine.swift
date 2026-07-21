import Foundation
import Observation

struct SyncBackoffPolicy: Sendable {
  var maxAttempts: Int
  var initialDelayNanoseconds: UInt64
  var multiplier: UInt64

  static let production = SyncBackoffPolicy(
    maxAttempts: 4,
    initialDelayNanoseconds: 500_000_000,
    multiplier: 2
  )

  static let test = SyncBackoffPolicy(
    maxAttempts: 3,
    initialDelayNanoseconds: 10_000_000,
    multiplier: 2
  )

  func delayNanoseconds(forAttempt attempt: Int) -> UInt64 {
    var delay = initialDelayNanoseconds
    var remaining = max(0, attempt)
    while remaining > 0 {
      delay &*= multiplier
      remaining -= 1
    }
    return delay
  }
}

@MainActor
@Observable
final class SyncEngine {
  private let client: any APIRequesting
  private let auth: AuthService
  private let repository: OrdersRepository
  private let mutationQueue: MutationQueue
  private let uploadPipeline: UploadPipeline
  private let backoff: SyncBackoffPolicy
  private let sleeper: @MainActor (UInt64) async -> Void

  private(set) var lastSyncAt: Date?
  private(set) var showsOfflineBanner = false
  private(set) var lastErrorMessage: String?
  private(set) var conflictNotice: String?
  private(set) var isSyncing = false

  init(
    client: any APIRequesting,
    auth: AuthService,
    repository: OrdersRepository,
    mutationQueue: MutationQueue,
    uploadPipeline: UploadPipeline,
    backoff: SyncBackoffPolicy = .production,
    sleeper: (@MainActor (UInt64) async -> Void)? = nil
  ) {
    self.client = client
    self.auth = auth
    self.repository = repository
    self.mutationQueue = mutationQueue
    self.uploadPipeline = uploadPipeline
    self.backoff = backoff
    self.sleeper = sleeper ?? { nanoseconds in
      try? await Task.sleep(nanoseconds: nanoseconds)
    }
  }

  /// Pending uploads → drain mutations → incremental pull.
  func syncAll() async throws {
    guard !isSyncing else { return }
    isSyncing = true
    defer { isSyncing = false }

    guard try await auth.refreshIfNeeded() != nil else {
      throw APIError.unauthorized(code: "missing_session", message: "Not signed in")
    }

    var attempt = 0
    while true {
      do {
        try await uploadPipeline.flushPendingUploads()
        try await mutationQueue.drain()
        try await pullNow()
        refreshConflictNotice()
        return
      } catch let error as APIError {
        switch error {
        case .transport:
          showsOfflineBanner = true
          lastErrorMessage = "Sin conexión. Intenta de nuevo."
          if attempt + 1 >= backoff.maxAttempts {
            throw error
          }
          let delay = backoff.delayNanoseconds(forAttempt: attempt)
          await sleeper(delay)
          attempt += 1
        default:
          lastErrorMessage = "No se pudo sincronizar."
          throw error
        }
      } catch {
        lastErrorMessage = "No se pudo sincronizar."
        throw error
      }
    }
  }

  func pullNow() async throws {
    guard try await auth.refreshIfNeeded() != nil else {
      throw APIError.unauthorized(code: "missing_session", message: "Not signed in")
    }

    let cursor = try repository.syncCursor()
    do {
      let pull = try await fetchPull(cursor: cursor)
      try applyPull(pull)
    } catch let error as APIError {
      switch error {
      case .unauthorized:
        _ = try await auth.refreshIfNeeded(force: true)
        let pull = try await fetchPull(cursor: cursor)
        try applyPull(pull)
      case .transport:
        showsOfflineBanner = true
        lastErrorMessage = "Sin conexión. Intenta de nuevo."
        throw error
      default:
        lastErrorMessage = "No se pudo sincronizar."
        throw error
      }
    }
  }

  private func fetchPull(cursor: Int) async throws -> MobileDTO.PullResponse {
    try await client.request(
      MobileDTO.PullResponse.self,
      method: "GET",
      path: "api/mobile/v1/sync/pull",
      queryItems: [URLQueryItem(name: "cursor", value: String(cursor))],
      body: nil,
      authenticated: true
    )
  }

  private func applyPull(_ pull: MobileDTO.PullResponse) throws {
    try repository.apply(pull)
    lastSyncAt = MobileISO8601.date(from: pull.serverTime) ?? Date()
    showsOfflineBanner = false
    lastErrorMessage = nil
    refreshConflictNotice()
  }

  private func refreshConflictNotice() {
    let orders = (try? repository.activeOrders()) ?? []
    if orders.contains(where: OrderPresentation.needsAdministrativeReview) {
      conflictNotice = OrderPresentation.administrativeReviewMessage
    } else {
      conflictNotice = nil
    }
  }
}
