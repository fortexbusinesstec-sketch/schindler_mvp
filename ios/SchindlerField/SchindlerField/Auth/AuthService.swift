import Foundation
import Observation

@MainActor
@Observable
final class AuthService {
  private let client: any APIRequesting
  private let keychain: any KeychainStoring

  private(set) var currentSession: AuthSession?
  private(set) var lastErrorMessage: String?

  init(client: any APIRequesting, keychain: any KeychainStoring, config: AppConfig) {
    self.client = client
    self.keychain = keychain
    _ = config
    self.currentSession = try? keychain.loadSession()
  }

  static func live(
    config: AppConfig = .current,
    keychain: any KeychainStoring = KeychainStore()
  ) -> AuthService {
    let client = APIClient(
      baseURL: config.apiBaseURL,
      accessTokenProvider: {
        try? keychain.loadSession()?.accessToken
      }
    )
    return AuthService(client: client, keychain: keychain, config: config)
  }

  func login(email: String, password: String, deviceId: String) async throws {
    lastErrorMessage = nil
    let normalizedEmail = email
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .lowercased()

    let body = LoginBody(email: normalizedEmail, password: password, deviceId: deviceId)
    let tokens: MobileDTO.AuthTokens
    do {
      tokens = try await client.request(
        MobileDTO.AuthTokens.self,
        method: "POST",
        path: "api/mobile/v1/auth/login",
        queryItems: [],
        body: body,
        authenticated: false
      )
    } catch {
      lastErrorMessage = Self.userFacingMessage(for: error)
      throw error
    }

    let session = try AuthSession(tokens: tokens)
    try keychain.saveSession(session)
    currentSession = session
  }

  @discardableResult
  func refreshIfNeeded(force: Bool = false) async throws -> String? {
    guard let session = try keychain.loadSession() else {
      currentSession = nil
      return nil
    }
    currentSession = session

    let refreshThreshold = Date().addingTimeInterval(60)
    if !force, session.accessExpiresAt >= refreshThreshold {
      return session.accessToken
    }

    let body = RefreshBody(refreshToken: session.refreshToken)
    let tokens = try await client.request(
      MobileDTO.AuthTokens.self,
      method: "POST",
      path: "api/mobile/v1/auth/refresh",
      queryItems: [],
      body: body,
      authenticated: false
    )
    let refreshed = try AuthSession(tokens: tokens)
    try keychain.saveSession(refreshed)
    currentSession = refreshed
    return refreshed.accessToken
  }

  func logout() async throws {
    lastErrorMessage = nil
    defer {
      try? keychain.clearSession()
      currentSession = nil
    }

    do {
      try await client.request(
        method: "POST",
        path: "api/mobile/v1/auth/logout",
        queryItems: [],
        body: nil,
        authenticated: true
      )
    } catch {
      // Local session must clear even if the network call fails.
      lastErrorMessage = Self.userFacingMessage(for: error)
    }
  }

  private static func userFacingMessage(for error: Error) -> String {
    switch error as? APIError {
    case .forbidden:
      return "Esta cuenta no tiene acceso de técnico en la app móvil."
    case .unauthorized, .invalidRequest:
      #if DEBUG
      return "Credenciales inválidas. Si el usuario existe, corre `npm run db:hash-user-passwords` en el backend."
      #else
      return "No se pudo iniciar sesión. Verifica correo y contraseña."
      #endif
    case .transport(let detail):
      #if DEBUG
      return "Sin conexión con \(AppConfig.current.apiBaseURL.absoluteString). ¿`npm run dev` activo? (\(detail))"
      #else
      return "Sin conexión. Intenta de nuevo."
      #endif
    case .decoding:
      return "El servidor respondió, pero el formato no es válido."
    case .http(let status, _, let message):
      return message ?? "Error del servidor (\(status))."
    default:
      return "Ocurrió un error. Intenta de nuevo."
    }
  }
}

private struct LoginBody: Encodable, Sendable {
  var email: String
  var password: String
  var deviceId: String
}

private struct RefreshBody: Encodable, Sendable {
  var refreshToken: String
}

extension AuthSession {
  init(tokens: MobileDTO.AuthTokens) throws {
    guard let accessExpiresAt = MobileISO8601.date(from: tokens.accessExpiresAt),
          let refreshExpiresAt = MobileISO8601.date(from: tokens.refreshExpiresAt)
    else {
      throw APIError.decoding("Invalid token expiry date")
    }
    self.init(
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessExpiresAt: accessExpiresAt,
      refreshExpiresAt: refreshExpiresAt,
      technicianId: tokens.technician.id,
      technicianFullName: tokens.technician.fullName,
      technicianEmail: tokens.technician.email
    )
  }
}

enum MobileISO8601 {
  static func date(from string: String) -> Date? {
    let withFractional = ISO8601DateFormatter()
    withFractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = withFractional.date(from: string) {
      return date
    }
    let withoutFractional = ISO8601DateFormatter()
    withoutFractional.formatOptions = [.withInternetDateTime]
    return withoutFractional.date(from: string)
  }

  static func string(from date: Date) -> String {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter.string(from: date)
  }
}
