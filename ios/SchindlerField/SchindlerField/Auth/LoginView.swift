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
      VStack(spacing: 24) {
        Text("Schindler Field")
          .font(.largeTitle.weight(.bold))
          .foregroundStyle(SchindlerTheme.brandRed)
          .frame(maxWidth: .infinity, alignment: .leading)

        VStack(alignment: .leading, spacing: 12) {
          TextField("Correo", text: $email)
            .textContentType(.username)
            .keyboardType(.emailAddress)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .padding()
            .background(SchindlerTheme.card)
            .clipShape(RoundedRectangle(cornerRadius: 10))
            .accessibilityLabel("Correo")

          HStack(spacing: 8) {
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
                .foregroundStyle(.secondary)
                .frame(width: SchindlerTheme.minTap, height: SchindlerTheme.minTap)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(isPasswordVisible ? "Ocultar contraseña" : "Mostrar contraseña")
          }
          .padding(.leading)
          .padding(.trailing, 4)
          .background(SchindlerTheme.card)
          .clipShape(RoundedRectangle(cornerRadius: 10))
        }

        if let errorMessage {
          Text(errorMessage)
            .font(.footnote)
            .foregroundStyle(.red)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityIdentifier("loginError")
        }

        #if DEBUG
        Text("API: \(AppConfig.current.apiBaseURL.absoluteString)")
          .font(.caption2)
          .foregroundStyle(.secondary)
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
              Text("Iniciar sesión")
                .fontWeight(.semibold)
            }
          }
          .frame(maxWidth: .infinity)
          .frame(minHeight: SchindlerTheme.minTap)
        }
        .buttonStyle(.borderedProminent)
        .tint(SchindlerTheme.brandRed)
        .disabled(isSubmitting || email.isEmpty || password.isEmpty)

        Spacer()
      }
      .padding(24)
      .background(SchindlerTheme.canvas.ignoresSafeArea())
      .navigationBarHidden(true)
    }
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
