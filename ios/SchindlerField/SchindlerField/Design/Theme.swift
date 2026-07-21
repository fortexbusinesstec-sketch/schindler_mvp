import SwiftUI
import UIKit

enum SchindlerTheme {
  static let brandRed = Color(red: 220 / 255, green: 0, blue: 0)
  /// iOS grouped background (system light gray).
  static let canvas = Color(uiColor: .systemGroupedBackground)
  /// Elevated surface for cards / inputs.
  static let card = Color(uiColor: .secondarySystemGroupedBackground)
  static let fill = Color(uiColor: .tertiarySystemFill)
  static let minTap: CGFloat = 44
  static let success = Color(red: 0.12, green: 0.55, blue: 0.28)
  static let pending = Color(uiColor: .secondaryLabel)
  static let border = Color(uiColor: .separator).opacity(0.45)
  static let label = Color(uiColor: .label)
  static let secondaryLabel = Color(uiColor: .secondaryLabel)

  static let radiusS: CGFloat = 10
  static let radiusM: CGFloat = 14
  static let radiusL: CGFloat = 20

  static func statusColor(for status: String) -> Color {
    switch status {
    case "in_progress": return Color(uiColor: .systemBlue)
    case "assigned", "pending": return brandRed
    case "completed": return Color(uiColor: .secondaryLabel)
    default: return Color(uiColor: .label)
    }
  }
}

extension View {
  /// Soft elevated card matching modern iOS surfaces.
  func schindlerCard(cornerRadius: CGFloat = SchindlerTheme.radiusM, elevated: Bool = true) -> some View {
    self
      .background(SchindlerTheme.card)
      .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
      .shadow(
        color: elevated ? Color.black.opacity(0.06) : .clear,
        radius: elevated ? 10 : 0,
        y: elevated ? 4 : 0
      )
  }

  func schindlerScreenBackground() -> some View {
    self.background(SchindlerTheme.canvas.ignoresSafeArea())
  }
}
