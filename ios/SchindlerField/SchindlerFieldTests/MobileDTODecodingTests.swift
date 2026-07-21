import Foundation
import Testing
@testable import SchindlerField

struct MobileDTODecodingTests {
  @Test func decodesAuthTokens() throws {
    let json = """
    {"access_token":"a","refresh_token":"r","access_expires_at":"2026-07-20T12:15:00.000Z","refresh_expires_at":"2026-08-19T12:00:00.000Z","technician":{"id":"t1","full_name":"Ada","email":"ada@example.test"}}
    """.data(using: .utf8)!
    let tokens = try JSONDecoder.mobile.decode(MobileDTO.AuthTokens.self, from: json)
    #expect(tokens.technician.email == "ada@example.test")
    #expect(tokens.accessToken == "a")
    #expect(tokens.technician.fullName == "Ada")
  }

  @Test func decodesPullPayload() throws {
    let json = """
    {"cursor":3,"server_time":"2026-07-20T12:00:00.000Z","work_orders":[{"id":"o1","server_revision":1,"status":"assigned","review_status":"none","work_order_type":"CORRECTIVE","visit_date_time":null,"client":{"id":"c","name":"C"},"cost_center":{"id":"cc","name":"CC","address":"Addr"},"equipment":{"id":"e","code":"E1","type":null},"component":null,"action_type":null,"tasks":[{"id":"task","title":"T","response_type":"TEXT","required":true,"options":[],"requires_photo":false,"photo_category":null,"order_index":0,"template_version":1}],"responses":[],"materials":[],"attachments":[]}],"deleted_work_order_ids":[]}
    """.data(using: .utf8)!
    let pull = try JSONDecoder.mobile.decode(MobileDTO.PullResponse.self, from: json)
    #expect(pull.cursor == 3)
    #expect(pull.workOrders[0].tasks[0].templateVersion == 1)
    #expect(pull.workOrders[0].responses.isEmpty)
    #expect(pull.workOrders[0].materials.isEmpty)
    #expect(pull.workOrders[0].attachments.isEmpty)
  }

  @Test func decodesMutationResultAndPreparedUpload() throws {
    let resultJSON = """
    {"mutation_id":"m1","status":"applied","server_revision":2,"message":null}
    """.data(using: .utf8)!
    let result = try JSONDecoder.mobile.decode(MobileDTO.MutationResult.self, from: resultJSON)
    #expect(result.mutationId == "m1")
    #expect(result.status == "applied")
    #expect(result.serverRevision == 2)

    let uploadJSON = """
    {"upload_id":"u1","method":"PUT","upload_url":"https://example.test/put","required_headers":{"Content-Type":"image/jpeg"},"expires_at":"2026-07-20T12:10:00.000Z"}
    """.data(using: .utf8)!
    let upload = try JSONDecoder.mobile.decode(MobileDTO.PreparedUpload.self, from: uploadJSON)
    #expect(upload.uploadId == "u1")
    #expect(upload.method == "PUT")
    #expect(upload.uploadUrl.absoluteString == "https://example.test/put")
    #expect(upload.requiredHeaders["Content-Type"] == "image/jpeg")
  }

  @Test func encodesMutationWithSnakeCaseKeys() throws {
    let mutation = MobileDTO.Mutation(
      mutationId: "00000000-0000-4000-8000-000000000001",
      workOrderId: "o1",
      baseRevision: 1,
      type: "START_ORDER",
      occurredAt: "2026-07-20T12:00:00.000Z",
      payload: ["location_justification": .string("GPS denegado")]
    )
    let data = try JSONEncoder.mobile.encode(mutation)
    let object = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
    #expect(object["mutation_id"] as? String == mutation.mutationId)
    #expect(object["work_order_id"] as? String == "o1")
    #expect(object["base_revision"] as? Int == 1)
  }
}
