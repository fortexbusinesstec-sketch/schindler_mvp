import Foundation

enum SyncStatus: Equatable, Sendable {
  case idle
  case syncing
  case offline
  case failed(String)
  case synced(Date)
}

enum OrderPresentation {
  static func clientName(from order: LocalWorkOrder) -> String {
    decodeNamedEntity(order.clientJSON)?.name ?? "Cliente"
  }

  static func address(from order: LocalWorkOrder) -> String {
    decodeCostCenter(order.costCenterJSON)?.address ?? "—"
  }

  static func equipmentCode(from order: LocalWorkOrder) -> String {
    decodeEquipment(order.equipmentJSON)?.code ?? "—"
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
}
