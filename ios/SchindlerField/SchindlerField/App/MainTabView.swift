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
            Label("Hoy", systemImage: "sun.max.fill")
          }
          .tag(0)

        CalendarView()
          .tabItem {
            Label("Calendario", systemImage: "calendar")
          }
          .tag(1)

        ProfileView()
          .tabItem {
            Label("Perfil", systemImage: "person.crop.circle")
          }
          .tag(2)
      }
      .tint(SchindlerTheme.brandRed)
    }
    .background(SchindlerTheme.canvas.ignoresSafeArea())
    .toolbarBackground(.visible, for: .tabBar)
  }
}
