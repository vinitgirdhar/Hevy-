import ActivityKit
import Foundation
import Security
import SwiftUI

// Compiled into both the app and the widget extension.

/// The running workout as the Lock Screen and Dynamic Island show it.
public struct WorkoutActivityAttributes: ActivityAttributes, Sendable {
    public struct ContentState: Codable, Hashable, Sendable {
        public var startedAt: Date
        public var exercise: String
        /// "Set 2 of 4" or "All sets done".
        public var detail: String
        public var doneSets: Int
        public var totalSets: Int
        /// Rest countdown runs from `restStart` to `restEnd` (both set, or both nil).
        public var restStart: Date?
        public var restEnd: Date?
        /// Planned load of the next set, e.g. "60 kg × 8".
        public var nextPlan: String?
        /// The next set can be logged from the Lock Screen (has reps, not a to-failure set).
        public var canLog: Bool

        public init(startedAt: Date, exercise: String, detail: String, doneSets: Int, totalSets: Int, restStart: Date?, restEnd: Date?, nextPlan: String? = nil, canLog: Bool = false) {
            self.nextPlan = nextPlan
            self.canLog = canLog
            self.startedAt = startedAt
            self.exercise = exercise
            self.detail = detail
            self.doneSets = doneSets
            self.totalSets = totalSets
            self.restStart = restStart
            self.restEnd = restEnd
        }

        public var isResting: Bool {
            guard let restEnd else { return false }
            return restEnd > Date()
        }
    }

    public var sessionId: String
    public var workoutName: String
    public var accentHex: String

    public init(sessionId: String, workoutName: String, accentHex: String) {
        self.sessionId = sessionId
        self.workoutName = workoutName
        self.accentHex = accentHex
    }
}

/// What the Home Screen and Lock Screen widgets show, written by the app on every change.
public struct WidgetSnapshot: Codable, Sendable, Equatable {
    public struct MuscleChip: Codable, Sendable, Equatable, Hashable {
        public var name: String
        public var pct: Int

        public init(name: String, pct: Int) {
            self.name = name
            self.pct = pct
        }
    }

    public struct RoutineChip: Codable, Sendable, Equatable, Hashable {
        public var id: String
        public var name: String
        public var colorHex: String
        public var exercises: Int

        public init(id: String, name: String, colorHex: String, exercises: Int) {
            self.id = id
            self.name = name
            self.colorHex = colorHex
            self.exercises = exercises
        }
    }

    public var streak: Int
    public var weekDone: Int
    /// Trained or not, for each day of the current week (7 entries, first day of week first).
    public var weekDays: [Bool]
    /// Single-letter weekday labels matching `weekDays`.
    public var weekLabels: [String]
    public var lastSets: Int
    public var lastVolume: String?
    public var lastMinutes: Int?
    public var lastPRs: Int
    public var routines: [RoutineChip]
    public var weekGoal: Int
    /// Start of the day the "today" numbers belong to; a widget showing a later day shows zeros.
    public var day: Date
    public var todaySets: Int
    public var todayVolume: String
    public var todayMinutes: Int
    public var lastWorkout: String?
    public var lastWorkoutAt: Date?
    public var readyLabel: String?
    public var readyScore: Int?
    /// Most fatigued muscles first.
    public var muscles: [MuscleChip]
    public var accentHex: String
    public var activeName: String?
    public var activeStartedAt: Date?

    public init(
        streak: Int, weekDone: Int, weekGoal: Int, day: Date, todaySets: Int, todayVolume: String, todayMinutes: Int,
        lastWorkout: String?, lastWorkoutAt: Date?, readyLabel: String?, readyScore: Int?, muscles: [MuscleChip],
        accentHex: String, activeName: String?, activeStartedAt: Date?,
        weekDays: [Bool] = Array(repeating: false, count: 7), weekLabels: [String] = ["S", "M", "T", "W", "T", "F", "S"],
        lastSets: Int = 0, lastVolume: String? = nil, lastMinutes: Int? = nil, lastPRs: Int = 0,
        routines: [RoutineChip] = []
    ) {
        self.weekDays = weekDays
        self.weekLabels = weekLabels
        self.lastSets = lastSets
        self.lastVolume = lastVolume
        self.lastMinutes = lastMinutes
        self.lastPRs = lastPRs
        self.routines = routines
        self.streak = streak
        self.weekDone = weekDone
        self.weekGoal = weekGoal
        self.day = day
        self.todaySets = todaySets
        self.todayVolume = todayVolume
        self.todayMinutes = todayMinutes
        self.lastWorkout = lastWorkout
        self.lastWorkoutAt = lastWorkoutAt
        self.readyLabel = readyLabel
        self.readyScore = readyScore
        self.muscles = muscles
        self.accentHex = accentHex
        self.activeName = activeName
        self.activeStartedAt = activeStartedAt
    }

    public static let placeholder = WidgetSnapshot(
        streak: 4, weekDone: 2, weekGoal: 3, day: Calendar.current.startOfDay(for: Date()), todaySets: 18, todayVolume: "6,240 kg",
        todayMinutes: 52, lastWorkout: "Push", lastWorkoutAt: Date().addingTimeInterval(-86_400), readyLabel: "Pull", readyScore: 92,
        muscles: [MuscleChip(name: "Chest", pct: 41), MuscleChip(name: "Triceps", pct: 58), MuscleChip(name: "Shoulders", pct: 66)],
        accentHex: "#e4ff3a", activeName: nil, activeStartedAt: nil,
        weekDays: [false, true, false, true, false, false, false],
        lastSets: 16, lastVolume: "4,580 kg", lastMinutes: 55, lastPRs: 1,
        routines: [
            RoutineChip(id: "a", name: "Push", colorHex: "#ff9f0a", exercises: 6),
            RoutineChip(id: "b", name: "Pull", colorHex: "#bf5af2", exercises: 6),
            RoutineChip(id: "c", name: "Legs", colorHex: "#ffd60a", exercises: 5),
            RoutineChip(id: "d", name: "Upper", colorHex: "#0a84ff", exercises: 7),
        ]
    )
}

public enum SharedStore {
    /// App Group as written in the entitlements. Sideload signers (AltStore, SideStore, Sideloadly,
    /// free dev accounts) often re-sign with a renamed group, so the live one is looked up at runtime.
    public static let declaredGroup = "group.app.hevy.ios"
    private static let fileName = "widget-snapshot-v2.json"

    /// First candidate group the OS actually grants this process, or nil when none is entitled.
    public static let containerURL: URL? = {
        for group in candidateGroups() {
            if let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) {
                return url
            }
        }
        return nil
    }()

    static func candidateGroups() -> [String] {
        var out: [String] = []
        // AltStore / SideStore record the rewritten groups here.
        if let alt = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] { out += alt }
        out.append(declaredGroup)
        // Signers that derive the group from the (possibly changed) bundle id.
        var appId = Bundle.main.bundleIdentifier ?? ""
        if appId.hasSuffix(".widgets") { appId = String(appId.dropLast(".widgets".count)) }
        if !appId.isEmpty { out.append("group.\(appId)") }
        if let team = teamPrefix() {
            out.append("\(declaredGroup).\(team)")
            out.append("group.\(team).app.hevy.ios")
        }
        var seen = Set<String>()
        return out.filter { seen.insert($0).inserted }
    }

    /// Team id of whoever signed this build, read from the default keychain access group.
    private static func teamPrefix() -> String? {
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: "hevy-team-probe",
            kSecAttrService as String: "hevy-team-probe",
        ]
        var query = base
        query[kSecReturnAttributes as String] = true
        var result: CFTypeRef?
        var status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound {
            var add = base
            add[kSecReturnAttributes as String] = true
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            status = SecItemAdd(add as CFDictionary, &result)
        }
        guard status == errSecSuccess,
              let attrs = result as? [String: Any],
              let group = attrs[kSecAttrAccessGroup as String] as? String,
              let team = group.split(separator: ".").first else { return nil }
        return String(team)
    }

    public static func save(_ snapshot: WidgetSnapshot) {
        guard let dir = containerURL, let data = try? JSONEncoder().encode(snapshot) else { return }
        try? data.write(to: dir.appendingPathComponent(fileName), options: .atomic)
    }

    public static func load() -> WidgetSnapshot? {
        guard let dir = containerURL,
              let data = try? Data(contentsOf: dir.appendingPathComponent(fileName)) else { return nil }
        return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
    }
}

/// Deep links the widgets open.
public enum SharedLinks {
    public static let quickStart = URL(string: "hevy://start")!
    public static let openWorkout = URL(string: "hevy://workout")!
    public static let body = URL(string: "hevy://body")!
    public static let today = URL(string: "hevy://today")!
    public static let sessions = URL(string: "hevy://sessions")!

    /// Starts (or resumes) that routine.
    public static func startRoutine(_ id: String) -> URL {
        var c = URLComponents()
        c.scheme = "hevy"
        c.host = "start"
        c.queryItems = [URLQueryItem(name: "routine", value: id)]
        return c.url ?? quickStart
    }
}

public extension Color {
    /// `#rrggbb` to a colour (named apart from the app's own `Color(hex:)`).
    init(sharedHex hex: String) {
        let clean = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let value = UInt32(clean, radix: 16) ?? 0xE4FF3A
        self.init(
            red: Double((value >> 16) & 0xFF) / 255.0,
            green: Double((value >> 8) & 0xFF) / 255.0,
            blue: Double(value & 0xFF) / 255.0
        )
    }
    /// Black or white, whichever reads better on the `#rrggbb` fill.
    static func sharedInk(onHex hex: String) -> Color {
        let clean = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let v = UInt32(clean, radix: 16) ?? 0xE4FF3A
        let r = Double((v >> 16) & 0xFF), g = Double((v >> 8) & 0xFF), b = Double(v & 0xFF)
        return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? .black : .white
    }
}
