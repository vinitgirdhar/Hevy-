import SwiftUI

@main
public struct HEVYApp: App {
    @State private var store = AppStore()
    @State private var router = NavigationRouter()

    public init() {}

    public var body: some Scene {
        WindowGroup {
            RootContentView()
                .environment(store)
                .environment(router)
        }
    }
}
