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
  let executionStore: ExecutionStore
  let uploadPipeline: UploadPipeline
  let locationService: LocationService

  private(set) var syncStatus: SyncStatus = .idle
  private(set) var pendingCount: Int = 0

  private var didBootstrapSessionPull = false
  private var isNetworkMonitorRunning = false
  private let networkMonitor = NetworkReconnectMonitor()
  private static let lastTechnicianDefaultsKey = "schindler.field.lastTechnicianId"

  var session: AuthSession? { auth.currentSession }

  init(
    auth: AuthService,
    sync: SyncEngine,
    repository: OrdersRepository,
    modelContainer: ModelContainer,
    executionStore: ExecutionStore,
    uploadPipeline: UploadPipeline,
    locationService: LocationService = LocationService()
  ) {
    self.auth = auth
    self.sync = sync
    self.repository = repository
    self.modelContainer = modelContainer
    self.executionStore = executionStore
    self.uploadPipeline = uploadPipeline
    self.locationService = locationService
    refreshPendingCount()
    mirrorSyncStatus()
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
    let executionStore = ExecutionStore(context: container.mainContext)
    let uploadPipeline = UploadPipeline(
      client: client,
      context: container.mainContext,
      executionStore: executionStore
    )
    let mutationQueue = MutationQueue(client: client, context: container.mainContext)
    let sync = SyncEngine(
      client: client,
      auth: auth,
      repository: repository,
      mutationQueue: mutationQueue,
      uploadPipeline: uploadPipeline
    )
    return AppModel(
      auth: auth,
      sync: sync,
      repository: repository,
      modelContainer: container,
      executionStore: executionStore,
      uploadPipeline: uploadPipeline,
      locationService: LocationService()
    )
  }

  func handleScenePhase(_ phase: ScenePhase) {
    guard phase == .active, session != nil else { return }
    Task { await refreshQuietly() }
  }

  func handleSessionChange() {
    guard let session else {
      networkMonitor.stop()
      isNetworkMonitorRunning = false
      didBootstrapSessionPull = false
      syncStatus = .idle
      pendingCount = 0
      clearLocalSessionData()
      return
    }

    let lastTechnicianId = UserDefaults.standard.string(forKey: Self.lastTechnicianDefaultsKey)
    if lastTechnicianId != session.technicianId {
      clearLocalSessionData()
      UserDefaults.standard.set(session.technicianId, forKey: Self.lastTechnicianDefaultsKey)
      didBootstrapSessionPull = false
    }

    refreshPendingCount()
    startNetworkMonitorIfNeeded()
    guard !didBootstrapSessionPull else { return }
    didBootstrapSessionPull = true
    Task { await refreshQuietly() }
  }

  func refreshManually() async {
    await refreshQuietly()
  }

  func retrySync() async {
    await refreshQuietly()
  }

  func logout() async {
    networkMonitor.stop()
    isNetworkMonitorRunning = false
    do {
      try await auth.logout()
    } catch {
      // AuthService clears local session even on network failure.
    }
    clearLocalSessionData()
    didBootstrapSessionPull = false
    pendingCount = 0
    syncStatus = .idle
  }

  /// Clears SwiftData OT/sync state and on-disk evidence files (photos/signatures).
  private func clearLocalSessionData() {
    try? repository.resetLocalStore()
    try? FileStore().clearAllEvidence()
    UserDefaults.standard.removeObject(forKey: Self.lastTechnicianDefaultsKey)
  }

  func refreshPendingCount() {
    do {
      pendingCount = try repository.activeOrders().reduce(0) { $0 + $1.pendingCount }
    } catch {
      pendingCount = 0
    }
  }

  func prioritizedOrders() -> [LocalWorkOrder] {
    let orders = (try? repository.activeOrders()) ?? []
    return OrderPresentation.prioritized(orders)
  }

  func nextOrder() -> LocalWorkOrder? {
    OrderPresentation.nextOrder(from: prioritizedOrders())
  }

  private func startNetworkMonitorIfNeeded() {
    guard !isNetworkMonitorRunning else { return }
    isNetworkMonitorRunning = true
    networkMonitor.start { [weak self] in
      Task { @MainActor in
        await self?.refreshQuietly()
      }
    }
  }

  private func refreshQuietly() async {
    syncStatus = .syncing
    do {
      try await sync.syncAll()
      refreshPendingCount()
      mirrorSyncStatus()
    } catch {
      refreshPendingCount()
      mirrorSyncStatus()
    }
  }

  private func mirrorSyncStatus() {
    if sync.showsOfflineBanner {
      syncStatus = .offline
    } else if let message = sync.lastErrorMessage, !message.isEmpty {
      syncStatus = .failed(message)
    } else if let lastSyncAt = sync.lastSyncAt {
      syncStatus = .synced(lastSyncAt)
    } else {
      syncStatus = .idle
    }
  }
}
