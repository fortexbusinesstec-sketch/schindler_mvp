import Foundation
import Testing
@testable import SchindlerField

@MainActor
struct AuthServiceTests {
  @Test func loginStoresTokensInKeychain() async throws {
    let http = FakeAPIClient()
    http.stubLogin(sampleTokens(access: "access-1", refresh: "refresh-1", accessExpiresIn: 900))
    let keychain = InMemoryKeychain()
    let auth = AuthService(client: http, keychain: keychain, config: .current)

    try await auth.login(email: " Ada@Example.TEST ", password: "secret", deviceId: "iphone-sim")

    #expect(keychain.accessToken == "access-1")
    #expect(keychain.refreshToken == "refresh-1")
    #expect(!(keychain.accessToken ?? "").isEmpty)
    #expect(auth.currentSession?.technicianEmail == "ada@example.test")
    #expect(http.loginCallCount == 1)
    #expect(http.lastLoginEmail == "ada@example.test")
  }

  @Test func expiredAccessTriggersRefresh() async throws {
    let http = FakeAPIClient()
    http.stubRefresh(sampleTokens(access: "access-2", refresh: "refresh-2", accessExpiresIn: 900))
    let keychain = InMemoryKeychain()
    try keychain.saveSession(
      AuthSession(
        accessToken: "access-old",
        refreshToken: "refresh-old",
        accessExpiresAt: Date().addingTimeInterval(30),
        refreshExpiresAt: Date().addingTimeInterval(86_400),
        technicianId: "t1",
        technicianFullName: "Ada",
        technicianEmail: "ada@example.test"
      )
    )
    let auth = AuthService(client: http, keychain: keychain, config: .current)

    let token = try await auth.refreshIfNeeded()

    #expect(http.refreshCallCount == 1)
    #expect(http.lastRefreshToken == "refresh-old")
    #expect(token == "access-2")
    #expect(keychain.accessToken == "access-2")
    #expect(keychain.refreshToken == "refresh-2")
  }

  @Test func freshAccessSkipsRefresh() async throws {
    let http = FakeAPIClient()
    let keychain = InMemoryKeychain()
    try keychain.saveSession(
      AuthSession(
        accessToken: "access-fresh",
        refreshToken: "refresh-fresh",
        accessExpiresAt: Date().addingTimeInterval(600),
        refreshExpiresAt: Date().addingTimeInterval(86_400),
        technicianId: "t1",
        technicianFullName: "Ada",
        technicianEmail: "ada@example.test"
      )
    )
    let auth = AuthService(client: http, keychain: keychain, config: .current)

    let token = try await auth.refreshIfNeeded()

    #expect(http.refreshCallCount == 0)
    #expect(token == "access-fresh")
  }

  @Test func logoutClearsKeychainWithoutTouchingOtherStorage() async throws {
    let http = FakeAPIClient()
    let keychain = InMemoryKeychain()
    try keychain.saveSession(
      AuthSession(
        accessToken: "access-1",
        refreshToken: "refresh-1",
        accessExpiresAt: Date().addingTimeInterval(600),
        refreshExpiresAt: Date().addingTimeInterval(86_400),
        technicianId: "t1",
        technicianFullName: "Ada",
        technicianEmail: "ada@example.test"
      )
    )
    let sentinel = UserDefaults(suiteName: "AuthServiceTests.sentinel")!
    sentinel.set("draft-keep", forKey: "unrelated_draft")
    let auth = AuthService(client: http, keychain: keychain, config: .current)

    try await auth.logout()

    #expect(http.logoutCallCount == 1)
    #expect(keychain.accessToken == nil)
    #expect(keychain.refreshToken == nil)
    #expect(auth.currentSession == nil)
    #expect(sentinel.string(forKey: "unrelated_draft") == "draft-keep")
    sentinel.removePersistentDomain(forName: "AuthServiceTests.sentinel")
  }
}

// MARK: - Fakes

final class FakeAPIClient: APIRequesting, @unchecked Sendable {
  private var loginTokens: MobileDTO.AuthTokens?
  private var refreshTokens: MobileDTO.AuthTokens?
  private var pullResponse: MobileDTO.PullResponse?
  private var pushResults: [MobileDTO.MutationResult]?
  var stubPushHandler: (@Sendable ([MobileDTO.Mutation]) -> [MobileDTO.MutationResult])?
  var pushAutoApply = false
  private var preparedUpload: MobileDTO.PreparedUpload?
  private var uploadConfirmation: MobileDTO.UploadConfirmation?
  private(set) var loginCallCount = 0
  private(set) var refreshCallCount = 0
  private(set) var logoutCallCount = 0
  private(set) var pullCallCount = 0
  private(set) var pushCallCount = 0
  private(set) var prepareCallCount = 0
  private(set) var confirmCallCount = 0
  private(set) var lastLoginEmail: String?
  private(set) var lastRefreshToken: String?
  private(set) var lastPullCursor: String?
  private(set) var lastPushMutationIds: [String] = []
  private(set) var allPushedMutationIds: [String] = []
  private(set) var pushBatchSizes: [Int] = []
  private(set) var lastPrepareKind: String?
  var pullUnauthorizedBeforeSuccess = false
  var pullTransportError = false
  var pushTransportError = false
  /// When > 0, the next N sync/push calls throw transport before succeeding.
  var pushTransportFailuresRemaining = 0
  /// When > 0, the next N sync/pull calls throw transport before succeeding.
  var pullTransportFailuresRemaining = 0
  private var didEmitPullUnauthorized = false

  func stubLogin(_ tokens: MobileDTO.AuthTokens) {
    loginTokens = tokens
  }

  func stubRefresh(_ tokens: MobileDTO.AuthTokens) {
    refreshTokens = tokens
  }

  func stubPull(_ response: MobileDTO.PullResponse) {
    pullResponse = response
  }

  func stubPush(_ results: [MobileDTO.MutationResult]) {
    pushResults = results
    stubPushHandler = nil
    pushAutoApply = false
  }

  func stubPrepare(_ response: MobileDTO.PreparedUpload) {
    preparedUpload = response
  }

  func stubConfirm(_ response: MobileDTO.UploadConfirmation) {
    uploadConfirmation = response
  }

  func request<T: Decodable & Sendable>(
    _ type: T.Type,
    method: String,
    path: String,
    queryItems: [URLQueryItem],
    body: (any Encodable & Sendable)?,
    authenticated: Bool
  ) async throws -> T {
    let normalized = path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    if normalized.hasSuffix("auth/login") {
      loginCallCount += 1
      if let body {
        let data = try JSONEncoder.mobile.encode(AnyEncodableBox(body))
        let object = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        lastLoginEmail = object?["email"] as? String
      }
      guard let tokens = loginTokens else { throw APIError.invalidResponse }
      return try cast(tokens, to: type)
    }
    if normalized.hasSuffix("auth/refresh") {
      refreshCallCount += 1
      if let body {
        let data = try JSONEncoder.mobile.encode(AnyEncodableBox(body))
        let object = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        lastRefreshToken = object?["refresh_token"] as? String
      }
      guard let tokens = refreshTokens else { throw APIError.invalidResponse }
      return try cast(tokens, to: type)
    }
    if normalized.hasSuffix("sync/pull") {
      guard authenticated else {
        throw APIError.unauthorized(code: "missing_token", message: "Access token required")
      }
      pullCallCount += 1
      lastPullCursor = queryItems.first(where: { $0.name == "cursor" })?.value
      if pullTransportError {
        throw APIError.transport("offline")
      }
      if pullTransportFailuresRemaining > 0 {
        pullTransportFailuresRemaining -= 1
        throw APIError.transport("offline")
      }
      if pullUnauthorizedBeforeSuccess, !didEmitPullUnauthorized {
        didEmitPullUnauthorized = true
        throw APIError.unauthorized(code: "token_expired", message: "Access token expired")
      }
      guard let pull = pullResponse else { throw APIError.invalidResponse }
      return try cast(pull, to: type)
    }
    if normalized.hasSuffix("sync/push") {
      guard authenticated else {
        throw APIError.unauthorized(code: "missing_token", message: "Access token required")
      }
      pushCallCount += 1
      if pushTransportError {
        throw APIError.transport("offline")
      }
      if pushTransportFailuresRemaining > 0 {
        pushTransportFailuresRemaining -= 1
        throw APIError.transport("offline")
      }
      guard let body else { throw APIError.invalidResponse }
      let data = try JSONEncoder.mobile.encode(AnyEncodableBox(body))
      let request = try JSONDecoder.mobile.decode(MobileDTO.PushRequest.self, from: data)
      lastPushMutationIds = request.mutations.map(\.mutationId)
      allPushedMutationIds.append(contentsOf: lastPushMutationIds)
      pushBatchSizes.append(request.mutations.count)
      let results: [MobileDTO.MutationResult]
      if pushAutoApply {
        results = request.mutations.map {
          MobileDTO.MutationResult(
            mutationId: $0.mutationId,
            status: "applied",
            serverRevision: max(2, $0.baseRevision + 1),
            message: nil
          )
        }
      } else if let stubPushHandler {
        results = stubPushHandler(request.mutations)
      } else if let pushResults {
        results = pushResults
      } else {
        throw APIError.invalidResponse
      }
      return try cast(MobileDTO.PushResponse(mutations: results), to: type)
    }
    if normalized.hasSuffix("uploads/prepare") {
      guard authenticated else {
        throw APIError.unauthorized(code: "missing_token", message: "Access token required")
      }
      prepareCallCount += 1
      if let body {
        let data = try JSONEncoder.mobile.encode(AnyEncodableBox(body))
        let object = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        lastPrepareKind = object?["kind"] as? String
      }
      guard let preparedUpload else { throw APIError.invalidResponse }
      return try cast(preparedUpload, to: type)
    }
    if normalized.hasSuffix("uploads/confirm") {
      guard authenticated else {
        throw APIError.unauthorized(code: "missing_token", message: "Access token required")
      }
      confirmCallCount += 1
      guard let uploadConfirmation else { throw APIError.invalidResponse }
      return try cast(uploadConfirmation, to: type)
    }
    throw APIError.invalidResponse
  }

  func request(
    method: String,
    path: String,
    queryItems: [URLQueryItem],
    body: (any Encodable & Sendable)?,
    authenticated: Bool
  ) async throws {
    let normalized = path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    if normalized.hasSuffix("auth/logout") {
      logoutCallCount += 1
      guard authenticated else {
        throw APIError.unauthorized(code: "missing_token", message: "Access token required")
      }
      return
    }
    throw APIError.invalidResponse
  }

  private func cast<T: Decodable>(_ value: some Encodable, to type: T.Type) throws -> T {
    let data = try JSONEncoder.mobile.encode(value)
    return try JSONDecoder.mobile.decode(type, from: data)
  }
}

final class InMemoryKeychain: KeychainStoring, @unchecked Sendable {
  private var session: AuthSession?

  var accessToken: String? { session?.accessToken }
  var refreshToken: String? { session?.refreshToken }

  func loadSession() throws -> AuthSession? { session }

  func saveSession(_ session: AuthSession) throws {
    self.session = session
  }

  func clearSession() throws {
    session = nil
  }
}

private struct AnyEncodableBox: Encodable {
  private let encodeFunc: (Encoder) throws -> Void

  init(_ value: any Encodable) {
    encodeFunc = { encoder in try value.encode(to: encoder) }
  }

  func encode(to encoder: Encoder) throws {
    try encodeFunc(encoder)
  }
}

private func sampleTokens(
  access: String,
  refresh: String,
  accessExpiresIn: TimeInterval
) -> MobileDTO.AuthTokens {
  let accessExpires = MobileISO8601.string(from: Date().addingTimeInterval(accessExpiresIn))
  let refreshExpires = MobileISO8601.string(from: Date().addingTimeInterval(30 * 24 * 60 * 60))
  return MobileDTO.AuthTokens(
    accessToken: access,
    refreshToken: refresh,
    accessExpiresAt: accessExpires,
    refreshExpiresAt: refreshExpires,
    technician: MobileDTO.Technician(id: "t1", fullName: "Ada", email: "ada@example.test")
  )
}
