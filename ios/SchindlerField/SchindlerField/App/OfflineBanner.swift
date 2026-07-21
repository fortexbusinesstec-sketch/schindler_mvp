import SwiftUI

struct OfflineBanner: View {
  let isVisible: Bool

  var body: some View {
    if isVisible {
      Text("Sin conexión — mostrando datos locales")
        .font(.footnote)
        .foregroundStyle(.primary)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .padding(.horizontal, 12)
        .background(Color(red: 0.95, green: 0.93, blue: 0.82))
        .accessibilityIdentifier("offlineBanner")
        .accessibilityAddTraits(.isStaticText)
    }
  }
}
