import Foundation

enum SyncStatus: Equatable, Sendable {
  case idle
  case syncing
  case offline
  case failed(String)
  case synced(Date)
}

enum OrderPresentation {
  static let administrativeReviewMessage =
    "Tu trabajo se conservó para revisión administrativa"

  static func needsAdministrativeReview(_ order: LocalWorkOrder) -> Bool {
    if order.localExecutionStatus == LocalExecutionStatus.conflict.rawValue {
      return true
    }
    return order.reviewStatus.lowercased() == "pending"
  }

  static func clientName(from order: LocalWorkOrder) -> String {
    decodeNamedEntity(order.clientJSON)?.name ?? "Cliente"
  }

  static func address(from order: LocalWorkOrder) -> String {
    decodeCostCenter(order.costCenterJSON)?.address ?? "—"
  }

  static func equipmentCode(from order: LocalWorkOrder) -> String {
    decodeEquipment(order.equipmentJSON)?.code ?? "—"
  }

  static func componentName(from order: LocalWorkOrder) -> String? {
    decodeComponent(order.componentJSON)?.name
  }

  static func componentSAP(from order: LocalWorkOrder) -> String? {
    decodeComponent(order.componentJSON)?.sapPartCode
  }

  /// Best-effort text from component JSON when backend includes risks/instructions.
  static func risksText(from order: LocalWorkOrder) -> String? {
    stringField(in: order.componentJSON, keys: ["risks", "riesgos"])
  }

  static func instructionsText(from order: LocalWorkOrder) -> String? {
    stringField(in: order.componentJSON, keys: ["instructions", "instrucciones", "maintenance_criteria"])
      ?? order.actionType.map { "Acción: \($0)" }
  }

  /// Server-completed + synced, locally finalized, cancelled, or conflict → no further edits.
  static func isReadOnly(_ order: LocalWorkOrder) -> Bool {
    if order.status == "cancelled" { return true }
    switch order.localExecutionStatus {
    case LocalExecutionStatus.completedPendingSync.rawValue,
         LocalExecutionStatus.synced.rawValue,
         LocalExecutionStatus.conflict.rawValue:
      return true
    default:
      break
    }
    if order.status == "completed" {
      return true
    }
    return false
  }

  static func isStarted(_ order: LocalWorkOrder) -> Bool {
    switch order.localExecutionStatus {
    case LocalExecutionStatus.inProgress.rawValue,
         LocalExecutionStatus.completedPendingSync.rawValue,
         LocalExecutionStatus.synced.rawValue,
         LocalExecutionStatus.conflict.rawValue:
      return true
    default:
      break
    }
    return order.status == "in_progress" || order.status == "completed"
  }

  static func sortedTasks(from order: LocalWorkOrder) -> [LocalTask] {
    order.tasks.sorted { $0.orderIndex < $1.orderIndex }
  }

  static func taskOptions(_ task: LocalTask) -> [String] {
    guard let data = task.optionsJSON.data(using: .utf8),
          let options = try? JSONDecoder().decode([String].self, from: data)
    else {
      return []
    }
    return options
  }

  static func latestResponse(for task: LocalTask, on order: LocalWorkOrder) -> LocalResponse? {
    order.responses
      .filter { $0.workOrderTaskId == task.id }
      .sorted { $0.completedAt > $1.completedAt }
      .first
  }

  static func statusLabel(_ status: String) -> String {
    switch status {
    case "pending": return "Pendiente"
    case "assigned": return "Asignada"
    case "in_progress": return "En progreso"
    case "completed": return "Completada"
    case "cancelled": return "Cancelada"
    default: return status
    }
  }

  static func localStatusLabel(_ local: String) -> String? {
    switch local {
    case LocalExecutionStatus.inProgress.rawValue: return "En ejecución"
    case LocalExecutionStatus.completedPendingSync.rawValue: return "Completada · pendiente de envío"
    case LocalExecutionStatus.conflict.rawValue: return "Conflicto"
    case LocalExecutionStatus.synced.rawValue: return "Sincronizada"
    default: return nil
    }
  }

  static func formattedVisit(_ visitDateTime: String?) -> String {
    guard let visitDateTime, let date = MobileISO8601.date(from: visitDateTime) else {
      return "Sin fecha de visita"
    }
    return visitFormatter.string(from: date)
  }

  /// Priority: in_progress → assigned → pending → completed → other; then visit_date_time ascending (nil last).
  static func prioritized(_ orders: [LocalWorkOrder]) -> [LocalWorkOrder] {
    orders.sorted { lhs, rhs in
      let leftRank = statusRank(lhs)
      let rightRank = statusRank(rhs)
      if leftRank != rightRank { return leftRank < rightRank }
      switch (parseVisit(lhs.visitDateTime), parseVisit(rhs.visitDateTime)) {
      case let (l?, r?): return l < r
      case (_?, nil): return true
      case (nil, _?): return false
      case (nil, nil): return lhs.id < rhs.id
      }
    }
  }

  static func nextOrder(from orders: [LocalWorkOrder]) -> LocalWorkOrder? {
    prioritized(orders).first { order in
      order.status != "completed" && order.status != "cancelled"
    }
  }

  static func statusRank(_ order: LocalWorkOrder) -> Int {
    if order.localExecutionStatus == LocalExecutionStatus.inProgress.rawValue {
      return 0
    }
    switch order.status {
    case "in_progress": return 0
    case "assigned": return 1
    case "pending": return 2
    case "completed": return 3
    case "cancelled": return 4
    default: return 5
    }
  }

  static func parseVisit(_ value: String?) -> Date? {
    guard let value else { return nil }
    return MobileISO8601.date(from: value)
  }

  private static let visitFormatter: DateFormatter = {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_CO")
    formatter.dateStyle = .medium
    formatter.timeStyle = .short
    return formatter
  }()

  private static func decodeNamedEntity(_ json: String) -> MobileDTO.NamedEntity? {
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder.mobile.decode(MobileDTO.NamedEntity.self, from: data)
  }

  private static func decodeCostCenter(_ json: String) -> MobileDTO.CostCenter? {
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder.mobile.decode(MobileDTO.CostCenter.self, from: data)
  }

  private static func decodeEquipment(_ json: String) -> MobileDTO.Equipment? {
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder.mobile.decode(MobileDTO.Equipment.self, from: data)
  }

  private static func decodeComponent(_ json: String?) -> MobileDTO.Component? {
    guard let json, let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder.mobile.decode(MobileDTO.Component.self, from: data)
  }

  private static func stringField(in json: String?, keys: [String]) -> String? {
    guard let json, let data = json.data(using: .utf8),
          let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else {
      return nil
    }
    for key in keys {
      if let value = object[key] as? String {
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { return trimmed }
      }
      if let dict = object[key] as? [String: Any] {
        let parts = dict.values.compactMap { $0 as? String }.filter { !$0.isEmpty }
        if !parts.isEmpty { return parts.joined(separator: "\n") }
      }
      if let array = object[key] as? [Any] {
        let parts = array.compactMap { $0 as? String }.filter { !$0.isEmpty }
        if !parts.isEmpty { return parts.joined(separator: "\n") }
      }
    }
    return nil
  }
}
