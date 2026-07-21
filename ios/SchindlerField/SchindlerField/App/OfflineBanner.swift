import SwiftUI

struct OfflineBanner: View {
  let isVisible: Bool

  var body: some View {
    if isVisible {
      Label("Sin conexión — mostrando datos locales", systemImage: "wifi.slash")
        .font(.footnote.weight(.medium))
        .foregroundStyle(SchindlerTheme.label)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 10)
        .padding(.horizontal, 16)
        .background(.ultraThinMaterial)
        .overlay(alignment: .bottom) {
          Rectangle()
            .fill(Color.orange.opacity(0.55))
            .frame(height: 2)
        }
        .accessibilityIdentifier("offlineBanner")
        .accessibilityAddTraits(.isStaticText)
        .transition(.move(edge: .top).combined(with: .opacity))
    }
  }
}
