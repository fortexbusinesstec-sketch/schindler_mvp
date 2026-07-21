import Foundation

struct AppConfig: Sendable {
  var apiBaseURL: URL

  static var current: AppConfig {
    // Debug: Scheme env API_BASE_URL or localhost; Release: production HTTPS host
    if let raw = ProcessInfo.processInfo.environment["API_BASE_URL"], let url = URL(string: raw) {
      return AppConfig(apiBaseURL: url)
    }
    return AppConfig(apiBaseURL: URL(string: "http://127.0.0.1:3000")!)
  }
}
