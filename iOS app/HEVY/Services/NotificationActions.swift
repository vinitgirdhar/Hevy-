import Foundation
import UserNotifications

/// Handles the buttons on workout notifications ("Log set", "Log other reps") without opening the app,
/// and routes taps to the workout screen.
@MainActor
public final class NotificationActions: NSObject, UNUserNotificationCenterDelegate {
    public static let shared = NotificationActions()

    nonisolated public static let restCategory = "HEVY_REST_LOG"
    nonisolated public static let restOpenCategory = "HEVY_REST_OPEN"
    nonisolated static let logSetAction = "HEVY_LOG_SET"
    nonisolated static let logRepsAction = "HEVY_LOG_REPS"
    nonisolated static let addRestAction = "HEVY_ADD_REST"
    private let followUpId = "hevy-quicklog-result"

    private weak var store: AppStore?
    private weak var router: NavigationRouter?

    /// Call from `App.init` so actions tapped while the app is closed are delivered.
    public func install(store: AppStore, router: NavigationRouter) {
        self.store = store
        self.router = router
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        let logSet = UNNotificationAction(
            identifier: Self.logSetAction,
            title: "Log set as planned",
            options: [],
            icon: UNNotificationActionIcon(systemImageName: "checkmark.circle")
        )
        let logReps = UNTextInputNotificationAction(
            identifier: Self.logRepsAction,
            title: "Log with other reps…",
            options: [],
            icon: UNNotificationActionIcon(systemImageName: "number"),
            textInputButtonTitle: "Log",
            textInputPlaceholder: "Reps, e.g. 10"
        )
        let addRest = UNNotificationAction(
            identifier: Self.addRestAction,
            title: "Rest 30s more",
            options: [],
            icon: UNNotificationActionIcon(systemImageName: "timer")
        )
        center.setNotificationCategories([
            UNNotificationCategory(identifier: Self.restCategory, actions: [logSet, logReps, addRest], intentIdentifiers: []),
            UNNotificationCategory(identifier: Self.restOpenCategory, actions: [addRest], intentIdentifiers: []),
        ])
    }

    // Foreground: the logger already shows the timer, so only show the alert outside the workout screen.
    nonisolated public func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        let workoutVisible = await MainActor.run { router?.workoutOpen ?? false }
        return workoutVisible ? [] : [.banner, .sound, .list]
    }

    nonisolated public func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        let action = response.actionIdentifier
        let typed = (response as? UNTextInputNotificationResponse)?.userText
        await handle(action: action, typed: typed)
    }

    private func handle(action: String, typed: String?) async {
        guard let store else { return }
        if !store.isLoaded { await store.loadInitialData() }

        switch action {
        case Self.logSetAction:
            report(store.quickLogNextSet(), store: store)
        case Self.logRepsAction:
            let digits = (typed ?? "").filter(\.isNumber)
            guard let reps = Int(digits), reps > 0, reps < 1000 else {
                await post(title: "Set not logged", body: "Type the number of reps, for example 10.")
                return
            }
            report(store.quickLogNextSet(reps: reps), store: store)
        case Self.addRestAction:
            // The rest already ended, so start a fresh 30 s rest.
            store.updateActive { $0.restEnd = UnitFormat.nowMs() + 30_000 }
            store.scheduleRestNotification(endMs: UnitFormat.nowMs() + 30_000)
        case UNNotificationDefaultActionIdentifier:
            if store.active != nil { router?.clearAllAndGo(openWorkout: true) }
            return
        default:
            return
        }
        await store.saveNow()
    }

    private func report(_ result: QuickLogResult, store: AppStore) {
        switch result {
        case .logged:
            // Success is shown by the next rest alert (or the Live Activity); no extra banner.
            if store.active?.restEnd == nil {
                Task { await post(title: "Set logged", body: store.nextPendingSet().map { "Next: \($0.exerciseName) · set \($0.setNumber)" } ?? "All sets done. Open the app to finish.") }
            }
        case .needsApp:
            Task { await post(title: "Open the app to log this set", body: "It needs reps or an effort rating.") }
        case .allDone:
            Task { await post(title: "All sets done", body: "Open the app to finish your workout.") }
        case .noWorkout:
            Task { await post(title: "No workout running", body: "Start one in the app.") }
        }
    }

    private func post(title: String, body: String) async {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.threadIdentifier = "hevy-workout"
        let req = UNNotificationRequest(identifier: followUpId, content: content, trigger: nil)
        try? await UNUserNotificationCenter.current().add(req)
    }
}
