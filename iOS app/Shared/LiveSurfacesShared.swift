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

        public init(startedAt: Date, exercise: String, detail: String, doneSets: Int, totalSets: Int, restStart: Date?, restEnd: Date?) {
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

    public var streak: Int
    public var weekDone: Int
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
        accentHex: String, activeName: String?, activeStartedAt: Date?
    ) {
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
        accentHex: "#e4ff3a", activeName: nil, activeStartedAt: nil
    )
}

public enum SharedStore {
    /// App Group as written in the entitlements. Sideload signers (AltStore, SideStore, Sideloadly,
    /// free dev accounts) often re-sign with a renamed group, so the live one is looked up at runtime.
    public static let declaredGroup = "group.app.hevy.ios"
    private static let fileName = "widget-snapshot-v1.json"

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
}
