import SwiftUI
import UIKit

struct ProfileView: View {
  @Environment(AppModel.self) private var appModel
  @State private var isRetrying = false
  @State private var isLoggingOut = false

  var body: some View {
    NavigationStack {
      List {
        Section {
          HStack(spacing: 16) {
            ZStack {
              Circle()
                .fill(SchindlerTheme.brandRed.opacity(0.12))
                .frame(width: 64, height: 64)
              Text(initials)
                .font(.title2.weight(.semibold))
                .foregroundStyle(SchindlerTheme.brandRed)
            }
            .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 4) {
              Text(appModel.session?.technicianFullName ?? "Técnico")
                .font(.title3.weight(.semibold))
              Text(appModel.session?.technicianEmail ?? "—")
                .font(.subheadline)
                .foregroundStyle(SchindlerTheme.secondaryLabel)
            }
            Spacer(minLength: 0)
          }
          .padding(.vertical, 8)
          .accessibilityElement(children: .combine)
          .accessibilityLabel("\(appModel.session?.technicianFullName ?? "Técnico"), \(appModel.session?.technicianEmail ?? "")")
        }

        Section {
          LabeledContent {
            Text(lastSyncText)
          } label: {
            Label("Última sync", systemImage: "clock.arrow.circlepath")
          }
          LabeledContent {
            Text("\(appModel.pendingCount)")
              .foregroundStyle(appModel.pendingCount > 0 ? SchindlerTheme.brandRed : SchindlerTheme.label)
              .fontWeight(appModel.pendingCount > 0 ? .semibold : .regular)
          } label: {
            Label("Pendientes", systemImage: "arrow.up.circle")
          }
          LabeledContent {
            Text(statusText)
              .foregroundStyle(statusForeground)
          } label: {
            Label("Estado", systemImage: "antenna.radiowaves.left.and.right")
          }

          Button {
            Task { await retry() }
          } label: {
            HStack {
              Label("Reintentar", systemImage: "arrow.clockwise")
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
        } header: {
          Text("Sincronización")
            .textCase(nil)
        }

        Section {
          Button(role: .destructive) {
            Task { await logout() }
          } label: {
            HStack {
              Label("Cerrar sesión", systemImage: "rectangle.portrait.and.arrow.right")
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
      .navigationBarTitleDisplayMode(.large)
      .onAppear {
        appModel.refreshPendingCount()
      }
    }
  }

  private var initials: String {
    let name = appModel.session?.technicianFullName ?? ""
    let parts = name.split(separator: " ").prefix(2)
    let chars = parts.compactMap { $0.first.map(String.init) }
    return chars.isEmpty ? "T" : chars.joined().uppercased()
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

  private var statusForeground: Color {
    switch appModel.syncStatus {
    case .synced, .idle: return SchindlerTheme.success
    case .offline, .failed: return SchindlerTheme.brandRed
    case .syncing: return Color(uiColor: .systemBlue)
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
