import SwiftUI
import SwiftData

@main
struct SchindlerFieldApp: App {
  @State private var appModel: AppModel?
  @State private var bootstrapError: String?
  @Environment(\.scenePhase) private var scenePhase

  var body: some Scene {
    WindowGroup {
      Group {
        if let appModel {
          root(appModel)
            .environment(appModel.auth)
            .environment(appModel)
            .modelContainer(appModel.modelContainer)
            .onChange(of: scenePhase) { _, phase in
              appModel.handleScenePhase(phase)
            }
            .onChange(of: appModel.auth.currentSession?.technicianId) { _, _ in
              appModel.handleSessionChange()
            }
            .onAppear {
              appModel.handleSessionChange()
              appModel.handleScenePhase(scenePhase)
            }
        } else if let bootstrapError {
          Text(bootstrapError)
            .padding()
        } else {
          ProgressView("Cargando…")
            .task { bootstrap() }
        }
      }
    }
  }

  @ViewBuilder
  private func root(_ appModel: AppModel) -> some View {
    Group {
      if appModel.auth.currentSession != nil {
        VStack(spacing: 12) {
          Text("Schindler Field")
            .font(.title.weight(.semibold))
          if appModel.sync.showsOfflineBanner {
            Text("Sin conexión")
              .font(.footnote)
              .foregroundStyle(.secondary)
              .accessibilityIdentifier("offlineBanner")
          }
        }
      } else {
        LoginView(auth: appModel.auth)
      }
    }
  }

  private func bootstrap() {
    do {
      appModel = try AppModel.live()
    } catch {
      bootstrapError = "No se pudo iniciar el almacén local."
    }
  }
}
