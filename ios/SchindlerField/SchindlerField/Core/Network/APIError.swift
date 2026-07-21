import Foundation

enum APIError: Error, Sendable, Equatable {
  case invalidURL
  case invalidResponse
  case unauthorized(code: String?, message: String?)
  case forbidden(code: String?, message: String?)
  case invalidRequest(code: String?, message: String?)
  case http(statusCode: Int, code: String?, message: String?)
  case decoding(String)
  case transport(String)

  struct ServerBody: Decodable, Sendable {
    struct Detail: Decodable, Sendable {
      var code: String?
      var message: String?
    }

    var error: Detail?
  }

  static func from(statusCode: Int, data: Data) -> APIError {
    let body = try? JSONDecoder().decode(ServerBody.self, from: data)
    let code = body?.error?.code
    let message = body?.error?.message
    switch statusCode {
    case 401:
      return .unauthorized(code: code, message: message)
    case 403:
      return .forbidden(code: code, message: message)
    case 400:
      return .invalidRequest(code: code, message: message)
    default:
      return .http(statusCode: statusCode, code: code, message: message)
    }
  }
}
