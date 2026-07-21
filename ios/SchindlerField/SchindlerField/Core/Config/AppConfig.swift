import Foundation

struct AppConfig: Sendable {
  var apiBaseURL: URL

  static var current: AppConfig {
    if let raw = ProcessInfo.processInfo.environment["API_BASE_URL"], let url = URL(string: raw) {
      #if DEBUG
      return AppConfig(apiBaseURL: url)
      #else
      precondition(
        url.scheme?.lowercased() == "https",
        "API_BASE_URL must use https in Release builds"
      )
      return AppConfig(apiBaseURL: url)
      #endif
    }

    #if DEBUG
    return AppConfig(apiBaseURL: URL(string: "http://127.0.0.1:3000")!)
    #else
    preconditionFailure("API_BASE_URL environment variable is required in Release builds (https)")
    #endif
  }
}
