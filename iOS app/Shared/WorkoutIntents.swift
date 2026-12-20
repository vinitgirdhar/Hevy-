import AppIntents
import Foundation

// Compiled into both targets. Live Activity buttons run these in the app's process,
// where `WorkoutIntentBridge` is wired to the store at launch.

@MainActor
public enum WorkoutIntentBridge {
    public static var logNextSet: (@MainActor () async -> Void)?
    public static var adjustRest: (@MainActor (Int) async -> Void)?
    public static var skipRest: (@MainActor () async -> Void)?
}

public struct LogNextSetIntent: LiveActivityIntent {
    public static let title: LocalizedStringResource = "Log next set"
    public static let isDiscoverable = false

    public init() {}

    @MainActor
    public func perform() async throws -> some IntentResult {
        await WorkoutIntentBridge.logNextSet?()
        return .result()
    }
}

public struct AdjustRestIntent: LiveActivityIntent {
    public static let title: LocalizedStringResource = "Adjust rest"
    public static let isDiscoverable = false

    @Parameter(title: "Seconds")
    public var seconds: Int

    public init() {}

    public init(seconds: Int) {
        self.seconds = seconds
    }

    @MainActor
    public func perform() async throws -> some IntentResult {
        await WorkoutIntentBridge.adjustRest?(seconds)
        return .result()
    }
}

public struct SkipRestIntent: LiveActivityIntent {
    public static let title: LocalizedStringResource = "Skip rest"
    public static let isDiscoverable = false

    public init() {}

    @MainActor
    public func perform() async throws -> some IntentResult {
        await WorkoutIntentBridge.skipRest?()
        return .result()
    }
}
