import Foundation

extension WorkoutIntentBridge {
    /// Connects Live Activity buttons to the store. Called from `HEVYApp.init`, which also runs
    /// when a button launches the app in the background.
    static func install(store: AppStore) {
        logNextSet = { [weak store] in
            guard let store else { return }
            await store.loadInitialData()
            if store.quickLogNextSet() == .needsApp {
                // Lock Screen can't collect reps or an effort rating; the button is hidden in that case anyway.
                return
            }
            Haptics.success()
            await store.saveNow()
        }
        adjustRest = { [weak store] seconds in
            guard let store else { return }
            await store.loadInitialData()
            store.adjustRest(seconds: seconds)
            await store.saveNow()
        }
        skipRest = { [weak store] in
            guard let store else { return }
            await store.loadInitialData()
            store.skipRest()
            await store.saveNow()
        }
    }
}
