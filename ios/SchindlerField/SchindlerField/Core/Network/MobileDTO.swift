import Foundation

enum MobileDTO {
  struct AuthTokens: Codable, Sendable {
    var accessToken: String
    var refreshToken: String
    var accessExpiresAt: String
    var refreshExpiresAt: String
    var technician: Technician
  }

  struct Technician: Codable, Sendable {
    var id: String
    var fullName: String
    var email: String
  }

  struct PullResponse: Codable, Sendable {
    var cursor: Int
    var serverTime: String
    var workOrders: [WorkOrder]
    var deletedWorkOrderIds: [String]
  }

  struct WorkOrder: Codable, Sendable {
    var id: String
    var serverRevision: Int
    var status: String
    var reviewStatus: String
    var workOrderType: String
    var visitDateTime: String?
    var client: NamedEntity
    var costCenter: CostCenter
    var equipment: Equipment
    var component: Component?
    var actionType: String?
    var tasks: [Task]
    var responses: [Response]
    var materials: [Material]
    var attachments: [Attachment]
  }

  struct NamedEntity: Codable, Sendable {
    var id: String
    var name: String
  }

  struct CostCenter: Codable, Sendable {
    var id: String
    var name: String
    var address: String
  }

  struct Equipment: Codable, Sendable {
    var id: String
    var code: String
    var type: String?
  }

  struct Component: Codable, Sendable {
    var id: String
    var name: String
    var sapPartCode: String?
  }

  struct Task: Codable, Sendable {
    var id: String
    var title: String
    var responseType: String
    var required: Bool
    var options: [String]
    var requiresPhoto: Bool
    var photoCategory: String?
    var orderIndex: Int
    var templateVersion: Int
  }

  struct Response: Codable, Sendable {
    var id: String
    var workOrderTaskId: String
    var deviceId: String?
    var response: JSONValue
    var notes: String?
    var completedAt: String
  }

  struct Material: Codable, Sendable {
    var id: String
    var componentId: String?
    var sapPartCode: String?
    var actionType: String?
    var description: String
    var quantity: Double
    var unit: String?
    var observation: String?
  }

  struct Attachment: Codable, Sendable {
    var id: String
    var workOrderTaskId: String?
    var fileUrl: String
    var category: String?
    var r2Key: String?
    var contentType: String?
    var fileSize: Int?
    var checksum: String?
    var confirmedAt: String
  }

  struct Mutation: Codable, Sendable {
    var mutationId: String
    var workOrderId: String
    var baseRevision: Int
    var type: String
    var occurredAt: String
    var payload: [String: JSONValue]
  }

  struct PushRequest: Codable, Sendable {
    var mutations: [Mutation]
  }

  struct PushResponse: Codable, Sendable {
    var mutations: [MutationResult]
  }

  struct MutationResult: Codable, Sendable {
    var mutationId: String
    var status: String
    var serverRevision: Int
    var message: String?
  }

  struct PreparedUpload: Codable, Sendable {
    var uploadId: String
    var method: String
    var uploadUrl: URL
    var requiredHeaders: [String: String]
    var expiresAt: String
  }

  struct UploadConfirmation: Codable, Sendable {
    var uploadId: String
    var kind: String
    var attachmentId: String?
    var signatureId: String?
  }
}

/// Heterogeneous JSON value for mutation payloads and task responses.
enum JSONValue: Codable, Sendable, Equatable {
  case string(String)
  case number(Double)
  case bool(Bool)
  case object([String: JSONValue])
  case array([JSONValue])
  case null

  init(from decoder: Decoder) throws {
    let container = try decoder.singleValueContainer()
    if container.decodeNil() {
      self = .null
    } else if let value = try? container.decode(Bool.self) {
      self = .bool(value)
    } else if let value = try? container.decode(Double.self) {
      self = .number(value)
    } else if let value = try? container.decode(String.self) {
      self = .string(value)
    } else if let value = try? container.decode([String: JSONValue].self) {
      self = .object(value)
    } else if let value = try? container.decode([JSONValue].self) {
      self = .array(value)
    } else {
      throw DecodingError.dataCorruptedError(in: container, debugDescription: "Unsupported JSON value")
    }
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    switch self {
    case .string(let value):
      try container.encode(value)
    case .number(let value):
      try container.encode(value)
    case .bool(let value):
      try container.encode(value)
    case .object(let value):
      try container.encode(value)
    case .array(let value):
      try container.encode(value)
    case .null:
      try container.encodeNil()
    }
  }
}

extension JSONDecoder {
  static var mobile: JSONDecoder {
    let decoder = JSONDecoder()
    decoder.keyDecodingStrategy = .convertFromSnakeCase
    return decoder
  }
}

extension JSONEncoder {
  static var mobile: JSONEncoder {
    let encoder = JSONEncoder()
    encoder.keyEncodingStrategy = .convertToSnakeCase
    return encoder
  }
}
