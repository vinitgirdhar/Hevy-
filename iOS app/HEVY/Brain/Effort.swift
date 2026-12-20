import Foundation

public struct EffortMeta: Hashable, Sendable {
    public let level: Int
    public let label: String
    public let sub: String
    public let factor: Double
}

public enum EffortCatalog {
    public static let levels: [Int] = [1, 2, 3, 4, 5]

    public static let map: [Int: EffortMeta] = [
        1: EffortMeta(level: 1, label: "Easy", sub: "4+ reps left", factor: 0.6),
        2: EffortMeta(level: 2, label: "Moderate", sub: "3 reps left", factor: 0.8),
        3: EffortMeta(level: 3, label: "Hard", sub: "2 reps left", factor: 0.9),
        4: EffortMeta(level: 4, label: "Near failure", sub: "1 rep left", factor: 1.0),
        5: EffortMeta(level: 5, label: "Failure", sub: "Nothing left", factor: 1.1),
    ]

    public static func meta(_ level: Int) -> EffortMeta {
        map[level] ?? map[3]!
    }

    public static func hasWork(_ set: SetEntry) -> Bool {
        set.reps > 0 || (set.effort != nil && set.effort! > 0)
    }
}
