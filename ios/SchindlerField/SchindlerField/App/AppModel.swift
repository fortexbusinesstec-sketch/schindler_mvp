import Foundation
import Observation
import SwiftData
import SwiftUI

@MainActor
@Observable
final class AppModel {
  let auth: AuthService
  let sync: SyncEngine
  let repository: OrdersRepository
  let modelContainer: ModelContainer

  private var didBootstrapSessionPull = false

  init(
    auth: AuthService,
    sync: SyncEngine,
    repository: OrdersRepository,
    modelContainer: ModelContainer
  ) {
    self.auth = auth
    self.sync = sync
    self.repository = repository
    self.modelContainer = modelContainer
  }

  static func live(config: AppConfig = .current) throws -> AppModel {
    let schema = Schema(OrdersRepository.modelTypes)
    let container = try ModelContainer(for: schema)
    let repository = OrdersRepository(context: container.mainContext)
    let auth = AuthService.live(config: config)
    let client = APIClient(
      baseURL: config.apiBaseURL,
      accessTokenProvider: {
        try? KeychainStore().loadSession()?.accessToken
      }
    )
    let sync = SyncEngine(client: client, auth: auth, repository: repository)
    return AppModel(auth: auth, sync: sync, repository: repository, modelContainer: container)
  }

  func handleScenePhase(_ phase: ScenePhase) {
    guard phase == .active, auth.currentSession != nil else { return }
    Task { await refreshQuietly() }
  }

  func handleSessionChange() {
    guard auth.currentSession != nil else {
      didBootstrapSessionPull = false
      return
    }
    guard !didBootstrapSessionPull else { return }
    didBootstrapSessionPull = true
    Task { await refreshQuietly() }
  }

  func refreshManually() async {
    await refreshQuietly()
  }

  private func refreshQuietly() async {
    do {
      try await sync.pullNow()
    } catch {
      // Banner / lastErrorMessage updated by SyncEngine.
    }
  }
}
