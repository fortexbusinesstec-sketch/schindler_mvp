import SwiftUI

@main
struct SchindlerFieldApp: App {
  @State private var auth = AuthService.live()

  var body: some Scene {
    WindowGroup {
      Group {
        if auth.currentSession != nil {
          Text("Schindler Field")
            .font(.title.weight(.semibold))
        } else {
          LoginView(auth: auth)
        }
      }
      .environment(auth)
    }
  }
}
