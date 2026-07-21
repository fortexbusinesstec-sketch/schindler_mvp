import Foundation
import Network

/// Observes path changes and invokes a callback when connectivity returns after an outage.
@MainActor
final class NetworkReconnectMonitor {
  private var monitor: NWPathMonitor?
  private let queue = DispatchQueue(label: "com.schindler.field.network-monitor")
  private var wasUnsatisfied = false
  private var onReconnect: (() -> Void)?

  func start(onReconnect: @escaping () -> Void) {
    stop()
    self.onReconnect = onReconnect
    let monitor = NWPathMonitor()
    self.monitor = monitor
    monitor.pathUpdateHandler = { [weak self] path in
      Task { @MainActor in
        guard let self else { return }
        if path.status == .satisfied {
          if self.wasUnsatisfied {
            self.wasUnsatisfied = false
            self.onReconnect?()
          }
        } else {
          self.wasUnsatisfied = true
        }
      }
    }
    monitor.start(queue: queue)
  }

  func stop() {
    monitor?.cancel()
    monitor = nil
    onReconnect = nil
    wasUnsatisfied = false
  }
}
