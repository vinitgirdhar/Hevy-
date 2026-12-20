import SwiftUI

@main
public struct HEVYApp: App {
    @State private var store: AppStore
    @State private var router: NavigationRouter

    public init() {
        let store = AppStore()
        let router = NavigationRouter()
        _store = State(initialValue: store)
        _router = State(initialValue: router)
        // Before launch finishes, so notification actions and Live Activity buttons reach this store.
        NotificationActions.shared.install(store: store, router: router)
        WorkoutIntentBridge.install(store: store)
    }

    public var body: some Scene {
        WindowGroup {
            RootContentView()
                .environment(store)
                .environment(router)
        }
    }
}
