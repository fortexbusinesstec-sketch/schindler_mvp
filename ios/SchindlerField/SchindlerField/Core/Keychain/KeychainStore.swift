import Foundation
import Security

struct AuthSession: Codable, Sendable, Equatable {
  var accessToken: String
  var refreshToken: String
  var accessExpiresAt: Date
  var refreshExpiresAt: Date
  var technicianId: String
  var technicianFullName: String
  var technicianEmail: String
}

protocol KeychainStoring: Sendable {
  func loadSession() throws -> AuthSession?
  func saveSession(_ session: AuthSession) throws
  func clearSession() throws
}

enum KeychainError: Error, Sendable, Equatable {
  case unexpectedStatus(OSStatus)
  case encodingFailed
  case decodingFailed
}

struct KeychainStore: KeychainStoring {
  private let service: String
  private let account: String

  init(
    service: String = "com.schindler.field.auth",
    account: String = "session"
  ) {
    self.service = service
    self.account = account
  }

  func loadSession() throws -> AuthSession? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]

    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    if status == errSecItemNotFound {
      return nil
    }
    guard status == errSecSuccess else {
      throw KeychainError.unexpectedStatus(status)
    }
    guard let data = item as? Data else {
      throw KeychainError.decodingFailed
    }
    do {
      return try JSONDecoder().decode(AuthSession.self, from: data)
    } catch {
      throw KeychainError.decodingFailed
    }
  }

  func saveSession(_ session: AuthSession) throws {
    let data: Data
    do {
      data = try JSONEncoder().encode(session)
    } catch {
      throw KeychainError.encodingFailed
    }

    try clearSession()

    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecValueData as String: data,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]

    let status = SecItemAdd(query as CFDictionary, nil)
    guard status == errSecSuccess else {
      throw KeychainError.unexpectedStatus(status)
    }
  }

  func clearSession() throws {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
    ]
    let status = SecItemDelete(query as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw KeychainError.unexpectedStatus(status)
    }
  }
}
