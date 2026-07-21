import Foundation
import Observation

@MainActor
@Observable
final class SyncEngine {
  private let client: any APIRequesting
  private let auth: AuthService
  private let repository: OrdersRepository

  private(set) var lastSyncAt: Date?
  private(set) var showsOfflineBanner = false
  private(set) var lastErrorMessage: String?

  init(client: any APIRequesting, auth: AuthService, repository: OrdersRepository) {
    self.client = client
    self.auth = auth
    self.repository = repository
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
  }
}
