import Foundation

public enum ProgressMetric: String, CaseIterable, Hashable, Sendable, Identifiable {
    case heaviest
    case e1rm
    case bestSet
    case volume
    case reps

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .heaviest: "Heaviest weight"
        case .e1rm: "One rep max"
        case .bestSet: "Best set volume"
        case .volume: "Session volume"
        case .reps: "Total reps"
        }
    }

    public enum Kind: Sendable {
        case weight, volume, count
    }

    public var kind: Kind {
        switch self {
        case .heaviest, .e1rm: .weight
        case .bestSet, .volume: .volume
        case .reps: .count
        }
    }
}

public enum ProgressRange: String, CaseIterable, Hashable, Sendable, Identifiable {
    case m3 = "3m"
    case m6 = "6m"
    case y1 = "1y"
    case all = "all"

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .m3: "3M"
        case .m6: "6M"
        case .y1: "1Y"
        case .all: "All"
        }
    }

    public var months: Int? {
        switch self {
        case .m3: 3
        case .m6: 6
        case .y1: 12
        case .all: nil
        }
    }
}

public struct ProgressPoint: Identifiable, Hashable, Sendable {
    public var id: Double { t }
    public let t: Double
    public let v: Double
}

public struct LiftTrend: Identifiable, Hashable, Sendable {
    public var id: String { exerciseId }
    public let exerciseId: String
    public let points: [ProgressPoint]
    public let latest: Double
    public let change: Double
    public let metric: ProgressMetric
}

public enum ProgressEngine {
    public static func dayValue(_ d: DayGroup, metric: ProgressMetric) -> Double {
        let working = d.sets.map(\.set).filter { !$0.isWarmup }
        if metric == .heaviest {
            return working.map { BodyweightMath.load($0) }.max() ?? 0
        }
        let sets = working.filter { $0.reps > 0 }
        guard !sets.isEmpty else { return 0 }
        switch metric {
        case .heaviest:
            return 0
        case .e1rm:
            return sets.map { RecoveryEngine.e1rm(weight: BodyweightMath.load($0), reps: $0.reps) }.max() ?? 0
        case .bestSet:
            return sets.map { BodyweightMath.load($0) * Double($0.reps) }.max() ?? 0
        case .volume:
            return d.volume
        case .reps:
            return Double(sets.reduce(0) { $0 + $1.reps })
        }
    }

    public static func progressSeries(
        days: [DayGroup],
        metric: ProgressMetric,
        range: ProgressRange,
        now: Double,
        calendar: Calendar = .current
    ) -> [ProgressPoint] {
        let from: Double
        if let months = range.months {
            let d = Date(timeIntervalSince1970: now / 1000.0)
            let shifted = calendar.date(byAdding: .month, value: -months, to: d) ?? d
            from = shifted.timeIntervalSince1970 * 1000.0
        } else {
            from = -.infinity
        }
        return days
            .filter { $0.day >= from }
            .map { ProgressPoint(t: $0.day, v: dayValue($0, metric: metric)) }
            .filter { $0.v > 0 }
    }

    public static func availableMetrics(days: [DayGroup]) -> [ProgressMetric] {
        ProgressMetric.allCases.filter { m in
            days.contains { dayValue($0, metric: m) > 0 }
        }
    }

    public static func topLifts(sessions: [Session], now: Double, limit: Int = 4) -> [LiftTrend] {
        let since = now - 90.0 * RecoveryEngine.dayMs
        var order: [String] = []
        var daysPer: [String: Set<Double>] = [:]
        for s in sessions where s.startedAt >= since {
            let day = StatsEngine.startOfDay(s.startedAt)
            for e in s.exercises where e.sets.contains(where: { $0.done && !$0.isWarmup && $0.reps > 0 }) {
                if daysPer[e.exerciseId] == nil { order.append(e.exerciseId) }
                daysPer[e.exerciseId, default: []].insert(day)
            }
        }
        let ranked = order
            .enumerated()
            .filter { (daysPer[$0.element]?.count ?? 0) >= 2 }
            .sorted { a, b in
                let ca = daysPer[a.element]?.count ?? 0
                let cb = daysPer[b.element]?.count ?? 0
                if ca != cb { return ca > cb }
                return a.offset < b.offset
            }
            .prefix(limit)

        var out: [LiftTrend] = []
        for (_, exerciseId) in ranked {
            let days = HistoryEngine.groupByDay(HistoryEngine.loggedSets(sessions, exerciseId: exerciseId))
                .filter { $0.day >= since }
            let metric: ProgressMetric = days.contains { dayValue($0, metric: .e1rm) > 0 } ? .e1rm : .reps
            let points = days
                .map { ProgressPoint(t: $0.day, v: dayValue($0, metric: metric)) }
                .filter { $0.v > 0 }
            guard points.count >= 2 else { continue }
            let first = points.first?.v ?? 0
            let latest = points.last?.v ?? 0
            let change = first != 0 ? (latest - first) / first : 0
            out.append(LiftTrend(exerciseId: exerciseId, points: points, latest: latest, change: change, metric: metric))
        }
        return out
    }
}
