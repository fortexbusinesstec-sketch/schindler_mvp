import SwiftUI

struct SplashLoadingView: View {
  @State private var isPulsing = false
  @State private var isRotating = false
  @State private var opacity: Double = 0

  var body: some View {
    ZStack {
      SchindlerTheme.canvas
        .ignoresSafeArea()

      // Radial background glow
      RadialGradient(
        colors: [
          SchindlerTheme.brandRed.opacity(0.15),
          Color.clear
        ],
        center: .center,
        startRadius: 10,
        endRadius: 280
      )
      .ignoresSafeArea()

      VStack(spacing: 32) {
        Spacer()

        // Brand Icon Badge with animated ring & elevation
        ZStack {
          Circle()
            .fill(SchindlerTheme.brandRed.opacity(0.12))
            .frame(width: 110, height: 110)
            .scaleEffect(isPulsing ? 1.12 : 0.95)
            .opacity(isPulsing ? 0.7 : 0.4)

          Circle()
            .fill(SchindlerTheme.brandRed)
            .frame(width: 80, height: 80)
            .shadow(color: SchindlerTheme.brandRed.opacity(0.4), radius: 16, x: 0, y: 8)

          Image(systemName: "building.2.fill")
            .font(.system(size: 38, weight: .bold))
            .foregroundStyle(.white)
            .symbolRenderingMode(.hierarchical)
        }

        // App Branding Text
        VStack(spacing: 8) {
          Text("Schindler Field")
            .font(.system(size: 32, weight: .bold, design: .rounded))
            .foregroundStyle(SchindlerTheme.label)

          Text("Soluciones de Elevación en Campo")
            .font(.subheadline.weight(.medium))
            .foregroundStyle(SchindlerTheme.secondaryLabel)
        }

        Spacer()

        // Custom Loading Progress Bar
        VStack(spacing: 12) {
          ProgressView()
            .controlSize(.regular)
            .tint(SchindlerTheme.brandRed)

          Text("Inicializando almacén y sesión…")
            .font(.caption)
            .foregroundStyle(SchindlerTheme.secondaryLabel)
        }
        .padding(.bottom, 48)
      }
      .opacity(opacity)
    }
    .onAppear {
      withAnimation(.easeOut(duration: 0.6)) {
        opacity = 1.0
      }
      withAnimation(.easeInOut(duration: 1.4).repeatForever(autoreverses: true)) {
        isPulsing = true
      }
    }
  }
}

#Preview {
  SplashLoadingView()
}
