import SwiftUI

struct MainTabView: View {
  @Environment(AppModel.self) private var appModel
  @State private var selectedTab = 0

  var body: some View {
    VStack(spacing: 0) {
      OfflineBanner(isVisible: appModel.sync.showsOfflineBanner || appModel.syncStatus == .offline)

      TabView(selection: $selectedTab) {
        TodayView()
          .tabItem {
            Label("Hoy", systemImage: selectedTab == 0 ? "sun.max.fill" : "sun.max")
          }
          .tag(0)

        CalendarView()
          .tabItem {
            Label("Calendario", systemImage: "calendar")
          }
          .tag(1)

        ProfileView()
          .tabItem {
            Label("Perfil", systemImage: selectedTab == 2 ? "person.crop.circle.fill" : "person.crop.circle")
          }
          .tag(2)
      }
      .tint(SchindlerTheme.brandRedAdaptive)
    }
    .background(SchindlerTheme.canvas.ignoresSafeArea())
    .toolbarBackground(.ultraThinMaterial, for: .tabBar)
  }
}
