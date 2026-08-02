import SwiftUI
import UIKit

enum SchindlerTheme {
  static let brandRed = Color(red: 220 / 255, green: 0, blue: 0)
  /// Adaptive brand red that softens in Dark Mode to maintain accessibility contrast
  static let brandRedAdaptive = Color(uiColor: UIColor { trait in
    trait.userInterfaceStyle == .dark
      ? UIColor(red: 235 / 255, green: 70 / 255, blue: 70 / 255, alpha: 1)
      : UIColor(red: 220 / 255, green: 0, blue: 0, alpha: 1)
  })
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
    case "completed": return Color(uiColor: .systemGreen)
    default: return Color(uiColor: .label)
    }
  }

  static func statusIcon(for status: String) -> String {
    switch status {
    case "in_progress": return "play.circle.fill"
    case "assigned", "pending": return "clock.fill"
    case "completed": return "checkmark.circle.fill"
    default: return "circle"
    }
  }
}

/// A modern, pill-shaped badge for displaying OT execution status with icon & semantic color.
struct StatusBadgeView: View {
  let title: String
  let color: Color
  var iconName: String? = nil

  var body: some View {
    HStack(spacing: 4) {
      if let iconName {
        Image(systemName: iconName)
          .font(.caption2.weight(.bold))
      }
      Text(title)
        .font(.caption.weight(.semibold))
    }
    .foregroundStyle(color)
    .padding(.horizontal, 10)
    .padding(.vertical, 5)
    .background(color.opacity(0.12))
    .clipShape(Capsule())
    .overlay(
      Capsule()
        .stroke(color.opacity(0.25), lineWidth: 0.8)
    )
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

  /// High-impact hero card with subtle border and material backdrop for key features.
  func schindlerHeroCard(cornerRadius: CGFloat = SchindlerTheme.radiusL) -> some View {
    self
      .padding(18)
      .background(
        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
          .fill(SchindlerTheme.card)
          .shadow(color: Color.black.opacity(0.05), radius: 14, x: 0, y: 6)
      )
      .overlay(
        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
          .stroke(SchindlerTheme.border, lineWidth: 1)
      )
  }

  func schindlerScreenBackground() -> some View {
    self.background(SchindlerTheme.canvas.ignoresSafeArea())
  }
}

