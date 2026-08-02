import SwiftData
import SwiftUI
import UIKit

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
            .tint(SchindlerTheme.brandRedAdaptive)
            .transition(.opacity.combined(with: .scale(scale: 0.98)))
            .onChange(of: scenePhase) { _, phase in
              appModel.handleScenePhase(phase)
            }
            .onChange(of: appModel.auth.currentSession?.technicianId) { _, _ in
              appModel.handleSessionChange()
            }
            .onAppear {
              configureTabBarAppearance()
              appModel.handleSessionChange()
              appModel.handleScenePhase(scenePhase)
            }
        } else if let bootstrapError {
          VStack(spacing: 16) {
            Image(systemName: "exclamationmark.triangle.fill")
              .font(.system(size: 40))
              .foregroundStyle(SchindlerTheme.brandRed)
            Text(bootstrapError)
              .font(.body.weight(.medium))
              .multilineTextAlignment(.center)
          }
          .padding()
        } else {
          SplashLoadingView()
            .task {
              // Add brief delay for smooth branding splash presentation
              try? await Task.sleep(for: .milliseconds(700))
              withAnimation(.easeInOut(duration: 0.45)) {
                bootstrap()
              }
            }
        }
      }
    }
  }

  @ViewBuilder
  private func root(_ appModel: AppModel) -> some View {
    if appModel.session != nil {
      MainTabView()
    } else {
      LoginView(auth: appModel.auth)
    }
  }

  private func bootstrap() {
    do {
      appModel = try AppModel.live()
    } catch {
      bootstrapError = "No se pudo iniciar el almacén local."
    }
  }

  private func configureTabBarAppearance() {
    let tab = UITabBarAppearance()
    tab.configureWithDefaultBackground()
    UITabBar.appearance().standardAppearance = tab
    UITabBar.appearance().scrollEdgeAppearance = tab
    UITabBar.appearance().itemPositioning = .fill

    let nav = UINavigationBarAppearance()
    nav.configureWithDefaultBackground()
    UINavigationBar.appearance().standardAppearance = nav
    UINavigationBar.appearance().compactAppearance = nav
    UINavigationBar.appearance().scrollEdgeAppearance = nav
    UINavigationBar.appearance().prefersLargeTitles = true
  }
}
