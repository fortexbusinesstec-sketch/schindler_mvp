import SwiftUI
import UIKit

struct LoginView: View {
  @Bindable var auth: AuthService

  @State private var email = ""
  @State private var password = ""
  @State private var isPasswordVisible = false
  @State private var isSubmitting = false
  @State private var errorMessage: String?

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 28) {
          brandHeader
          credentialsCard
          if let errorMessage {
            HStack(spacing: 8) {
              Image(systemName: "exclamationmark.circle.fill")
              Text(errorMessage)
            }
            .font(.footnote)
            .foregroundStyle(SchindlerTheme.brandRedAdaptive)
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(SchindlerTheme.brandRed.opacity(0.08))
            .clipShape(RoundedRectangle(cornerRadius: SchindlerTheme.radiusS))
            .accessibilityIdentifier("loginError")
            .transition(.scale.combined(with: .opacity))
          }

          #if DEBUG
          Text("API: \(AppConfig.current.apiBaseURL.absoluteString)")
            .font(.caption2)
            .foregroundStyle(.tertiary)
            .frame(maxWidth: .infinity, alignment: .leading)
          #endif

          Button {
            Task { await submit() }
          } label: {
            Group {
              if isSubmitting {
                ProgressView()
                  .tint(.white)
              } else {
                HStack(spacing: 8) {
                  Text("Iniciar sesión")
                    .font(.body.weight(.bold))
                  Image(systemName: "arrow.right.circle.fill")
                }
              }
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: SchindlerTheme.minTap)
          }
          .buttonStyle(.borderedProminent)
          .controlSize(.large)
          .tint(SchindlerTheme.brandRedAdaptive)
          .scaleEffect(isSubmitting ? 0.98 : 1.0)
          .disabled(isSubmitting || email.isEmpty || password.isEmpty)
        }
        .padding(.horizontal, 24)
        .padding(.top, 48)
        .padding(.bottom, 32)
      }
      .schindlerScreenBackground()
      .toolbar(.hidden, for: .navigationBar)
      .sensoryFeedback(.error, trigger: errorMessage)
      .animation(.smooth(duration: 0.25), value: errorMessage)
    }
  }

  private var brandHeader: some View {
    VStack(alignment: .leading, spacing: 12) {
      ZStack {
        Circle()
          .fill(SchindlerTheme.brandRed.opacity(0.12))
          .frame(width: 64, height: 64)
        Image(systemName: "building.2.fill")
          .font(.system(size: 26, weight: .semibold))
          .foregroundStyle(SchindlerTheme.brandRed)
          .symbolRenderingMode(.hierarchical)
      }
      .accessibilityHidden(true)

      Text("Schindler Field")
        .font(.largeTitle.weight(.bold))
        .foregroundStyle(SchindlerTheme.brandRed)

      Text("Órdenes de trabajo en campo")
        .font(.subheadline)
        .foregroundStyle(SchindlerTheme.secondaryLabel)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var credentialsCard: some View {
    VStack(spacing: 0) {
      HStack(spacing: 12) {
        Image(systemName: "envelope.fill")
          .foregroundStyle(SchindlerTheme.secondaryLabel)
          .frame(width: 22)
        TextField("Correo", text: $email)
          .textContentType(.username)
          .keyboardType(.emailAddress)
          .textInputAutocapitalization(.never)
          .autocorrectionDisabled()
          .accessibilityLabel("Correo")
      }
      .frame(minHeight: SchindlerTheme.minTap)
      .padding(.horizontal, 16)

      Divider()
        .padding(.leading, 50)

      HStack(spacing: 12) {
        Image(systemName: "lock.fill")
          .foregroundStyle(SchindlerTheme.secondaryLabel)
          .frame(width: 22)
        Group {
          if isPasswordVisible {
            TextField("Contraseña", text: $password)
              .textContentType(.password)
              .textInputAutocapitalization(.never)
              .autocorrectionDisabled()
          } else {
            SecureField("Contraseña", text: $password)
              .textContentType(.password)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)

        Button {
          isPasswordVisible.toggle()
        } label: {
          Image(systemName: isPasswordVisible ? "eye.slash.fill" : "eye.fill")
            .foregroundStyle(SchindlerTheme.secondaryLabel)
            .frame(width: SchindlerTheme.minTap, height: SchindlerTheme.minTap)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isPasswordVisible ? "Ocultar contraseña" : "Mostrar contraseña")
      }
      .padding(.leading, 16)
      .padding(.trailing, 4)
    }
    .schindlerCard(cornerRadius: SchindlerTheme.radiusM)
  }

  @MainActor
  private func submit() async {
    errorMessage = nil
    isSubmitting = true
    defer { isSubmitting = false }
    do {
      let deviceId = UIDevice.current.identifierForVendor?.uuidString ?? "unknown-device"
      try await auth.login(email: email, password: password, deviceId: deviceId)
    } catch {
      errorMessage = auth.lastErrorMessage ?? "Ocurrió un error. Intenta de nuevo."
    }
  }
}
