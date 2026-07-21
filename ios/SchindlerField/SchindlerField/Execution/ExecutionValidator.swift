import Foundation

struct ExecutionValidationIssue: Equatable, Sendable {
  var code: String
  var message: String
}

struct ExecutionValidator: Sendable {
  func canComplete(_ order: LocalWorkOrder) -> Bool {
    validateCompletion(order).isEmpty
  }

  func validateCompletion(_ order: LocalWorkOrder) -> [ExecutionValidationIssue] {
    var issues: [ExecutionValidationIssue] = []

    if !hasStartLocation(on: order) {
      issues.append(
        ExecutionValidationIssue(
          code: "missing_location",
          message: "Se requiere GPS o una justificación de ubicación."
        )
      )
    }

    for task in order.tasks where task.required {
      let response = latestResponse(for: task.id, on: order)
      if !hasValidResponse(response) {
        issues.append(
          ExecutionValidationIssue(
            code: "missing_response",
            message: "Falta respuesta para la tarea obligatoria «\(task.title)»."
          )
        )
      }

      if task.requiresPhoto {
        let hasPhoto = order.attachments.contains(where: { $0.workOrderTaskId == task.id })
          || order.uploads.contains(where: {
            $0.taskId == task.id && $0.kind.lowercased() == "photo"
          })
        if !hasPhoto {
          issues.append(
            ExecutionValidationIssue(
              code: "missing_photo",
              message: "Falta foto requerida para «\(task.title)»."
            )
          )
        }
      }
    }

    for material in order.materials where material.quantity <= 0 {
      issues.append(
        ExecutionValidationIssue(
          code: "invalid_quantity",
          message: "La cantidad de repuesto debe ser mayor que cero."
        )
      )
    }

    if !hasSignatureAndName(on: order) {
      issues.append(
        ExecutionValidationIssue(
          code: "missing_signature",
          message: "La firma y el nombre del firmante son obligatorios."
        )
      )
    }

    return issues
  }

  private func latestResponse(for taskId: String, on order: LocalWorkOrder) -> LocalResponse? {
    order.responses
      .filter { $0.workOrderTaskId == taskId }
      .sorted { ($0.completedAt) > ($1.completedAt) }
      .first
  }

  private func hasValidResponse(_ response: LocalResponse?) -> Bool {
    guard let response else { return false }
    let trimmed = response.responseJSON.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty || trimmed == "null" {
      return false
    }
    if trimmed == #""""# {
      return false
    }
    return true
  }

  private func hasSignatureAndName(on order: LocalWorkOrder) -> Bool {
    // Local pending signature (offline) with signer name is enough to finalize locally.
    if let upload = order.uploads.first(where: { $0.kind.lowercased() == "signature" }),
       let name = upload.signerName?.trimmingCharacters(in: .whitespacesAndNewlines),
       !name.isEmpty
    {
      return true
    }

    let hasSignatureUpload = order.uploads.contains(where: { $0.kind.lowercased() == "signature" })
      || order.attachments.contains(where: {
        ($0.category ?? "").uppercased().contains("SIGNATURE")
      })

    guard hasSignatureUpload else { return false }

    for mutation in order.pendingMutations where mutation.type == "SAVE_SIGNATURE" {
      if let payload = decodePayload(mutation.payloadJSON),
         case let .string(name)? = payload["signer_name"],
         !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      {
        return true
      }
    }
    return false
  }

  private func hasStartLocation(on order: LocalWorkOrder) -> Bool {
    // Already started on server / pulled as in_progress.
    if order.status == "in_progress" || order.status == "completed" {
      return true
    }

    for mutation in order.pendingMutations where mutation.type == "START_ORDER" {
      guard let payload = decodePayload(mutation.payloadJSON) else { continue }
      if case let .string(text)? = payload["location_justification"],
         !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      {
        return true
      }
      if case .number = payload["latitude"], case .number = payload["longitude"] {
        return true
      }
    }
    return false
  }

  private func decodePayload(_ json: String) -> [String: JSONValue]? {
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder.mobile.decode([String: JSONValue].self, from: data)
  }
}
