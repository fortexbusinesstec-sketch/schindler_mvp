import SwiftUI

struct ProfileView: View {
  @Environment(AppModel.self) private var appModel
  @State private var isRetrying = false
  @State private var isLoggingOut = false

  var body: some View {
    NavigationStack {
      List {
        Section("Técnico") {
          LabeledContent("Nombre", value: appModel.session?.technicianFullName ?? "—")
          LabeledContent("Correo", value: appModel.session?.technicianEmail ?? "—")
        }

        Section("Sincronización") {
          LabeledContent("Última sync", value: lastSyncText)
          LabeledContent("Pendientes", value: "\(appModel.pendingCount)")
          LabeledContent("Estado", value: statusText)

          Button {
            Task { await retry() }
          } label: {
            HStack {
              Text("Reintentar")
                .fontWeight(.semibold)
              Spacer()
              if isRetrying {
                ProgressView()
              }
            }
            .frame(minHeight: SchindlerTheme.minTap)
          }
          .disabled(isRetrying || isLoggingOut)
          .tint(SchindlerTheme.brandRed)
          .accessibilityLabel("Reintentar sincronización")
        }

        Section {
          Button(role: .destructive) {
            Task { await logout() }
          } label: {
            HStack {
              Text("Cerrar sesión")
                .fontWeight(.semibold)
              Spacer()
              if isLoggingOut {
                ProgressView()
              }
            }
            .frame(minHeight: SchindlerTheme.minTap)
          }
          .disabled(isLoggingOut || isRetrying)
          .accessibilityLabel("Cerrar sesión")
        }
      }
      .listStyle(.insetGrouped)
      .scrollContentBackground(.hidden)
      .background(SchindlerTheme.canvas)
      .navigationTitle("Perfil")
      .onAppear {
        appModel.refreshPendingCount()
      }
    }
  }

  private var lastSyncText: String {
    guard let date = appModel.sync.lastSyncAt else { return "Nunca" }
    return Self.syncFormatter.string(from: date)
  }

  private var statusText: String {
    switch appModel.syncStatus {
    case .idle: return "Listo"
    case .syncing: return "Sincronizando…"
    case .offline: return "Sin conexión"
    case .failed(let message): return message
    case .synced: return "Al día"
    }
  }

  private func retry() async {
    isRetrying = true
    defer { isRetrying = false }
    await appModel.retrySync()
  }

  private func logout() async {
    isLoggingOut = true
    defer { isLoggingOut = false }
    await appModel.logout()
  }

  private static let syncFormatter: DateFormatter = {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_CO")
    formatter.dateStyle = .medium
    formatter.timeStyle = .short
    return formatter
  }()
}
