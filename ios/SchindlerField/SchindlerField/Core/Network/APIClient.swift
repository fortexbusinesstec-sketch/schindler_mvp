import Foundation

protocol APIRequesting: Sendable {
  func request<T: Decodable & Sendable>(
    _ type: T.Type,
    method: String,
    path: String,
    queryItems: [URLQueryItem],
    body: (any Encodable & Sendable)?,
    authenticated: Bool
  ) async throws -> T

  func request(
    method: String,
    path: String,
    queryItems: [URLQueryItem],
    body: (any Encodable & Sendable)?,
    authenticated: Bool
  ) async throws
}

struct APIClient: APIRequesting, Sendable {
  var baseURL: URL
  var session: URLSession
  var accessTokenProvider: @Sendable () async -> String?

  init(
    baseURL: URL,
    session: URLSession = .shared,
    accessTokenProvider: @escaping @Sendable () async -> String? = { nil }
  ) {
    self.baseURL = baseURL
    self.session = session
    self.accessTokenProvider = accessTokenProvider
  }

  func request<T: Decodable & Sendable>(
    _ type: T.Type,
    method: String = "GET",
    path: String,
    queryItems: [URLQueryItem] = [],
    body: (any Encodable & Sendable)? = nil,
    authenticated: Bool
  ) async throws -> T {
    let data = try await perform(
      method: method,
      path: path,
      queryItems: queryItems,
      body: body,
      authenticated: authenticated
    )
    do {
      return try JSONDecoder.mobile.decode(type, from: data)
    } catch {
      throw APIError.decoding(String(describing: error))
    }
  }

  func request(
    method: String,
    path: String,
    queryItems: [URLQueryItem] = [],
    body: (any Encodable & Sendable)? = nil,
    authenticated: Bool
  ) async throws {
    _ = try await perform(
      method: method,
      path: path,
      queryItems: queryItems,
      body: body,
      authenticated: authenticated
    )
  }

  private func perform(
    method: String,
    path: String,
    queryItems: [URLQueryItem],
    body: (any Encodable & Sendable)?,
    authenticated: Bool
  ) async throws -> Data {
    let trimmedPath = path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    guard var components = URLComponents(
      url: baseURL.appending(path: trimmedPath),
      resolvingAgainstBaseURL: true
    ) else {
      throw APIError.invalidURL
    }
    if !queryItems.isEmpty {
      components.queryItems = queryItems
    }
    guard let url = components.url else {
      throw APIError.invalidURL
    }

    var request = URLRequest(url: url)
    request.httpMethod = method
    request.cachePolicy = .reloadIgnoringLocalCacheData
    request.timeoutInterval = 30
    request.setValue("application/json", forHTTPHeaderField: "Accept")

    if let body {
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      do {
        request.httpBody = try JSONEncoder.mobile.encode(AnyEncodable(body))
      } catch {
        throw APIError.decoding(String(describing: error))
      }
    }

    if authenticated {
      guard let token = await accessTokenProvider(), !token.isEmpty else {
        throw APIError.unauthorized(code: "missing_token", message: "Access token required")
      }
      request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    }

    let data: Data
    let response: URLResponse
    do {
      (data, response) = try await session.data(for: request)
    } catch {
      throw APIError.transport(error.localizedDescription)
    }

    guard let http = response as? HTTPURLResponse else {
      throw APIError.invalidResponse
    }
    guard (200..<300).contains(http.statusCode) else {
      throw APIError.from(statusCode: http.statusCode, data: data)
    }
    return data
  }
}

private struct AnyEncodable: Encodable {
  private let encodeFunc: (Encoder) throws -> Void

  init(_ value: any Encodable) {
    encodeFunc = { encoder in
      try value.encode(to: encoder)
    }
  }

  func encode(to encoder: Encoder) throws {
    try encodeFunc(encoder)
  }
}
