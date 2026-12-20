import Foundation

public enum SuggestionKind: String, Hashable, Sendable {
    case reps
    case weight
    case reset
}

public struct PlannedSet: Hashable, Sendable {
    public let weight: Double
    public let reps: Int

    public init(weight: Double, reps: Int) {
        self.weight = weight
        self.reps = reps
    }
}

public struct Suggestion: Hashable, Sendable {
    public let kind: SuggestionKind
    public let sets: [PlannedSet]
    public let head: String
    public let detail: String
}

public enum ProgressionEngine {
    public static let minSessions: Int = 2

    public static func repRange(firstSetReps: Int) -> (low: Int, high: Int) {
        if firstSetReps <= 5 { return (3, 6) }
        if firstSetReps <= 8 { return (6, 10) }
        if firstSetReps <= 12 { return (8, 12) }
        return (12, 20)
    }

    public static func weightStep(weight: Double, equipment: Equipment, unit: WeightUnit = .kg) -> Double {
        if equipment == .bodyweight { return 0 }
        if unit == .lb {
            let lb = weight * UnitFormat.lbPerKg
            let step: Double = equipment == .barbell ? (lb >= 135 ? 10 : 5) : (lb < 20 ? 2.5 : 5)
            return step / UnitFormat.lbPerKg
        }
        switch equipment {
        case .barbell: return weight >= 60 ? 5 : 2.5
        case .dumbbell, .kettlebell: return weight < 10 ? 1 : 2
        case .machine, .cable, .other: return weight < 10 ? 1 : 2.5
        case .bodyweight: return 0
        }
    }

    public static func microStep(weight: Double, unit: WeightUnit = .kg) -> Double {
        if unit == .lb {
            return (weight * UnitFormat.lbPerKg >= 100 ? 5.0 : 2.5) / UnitFormat.lbPerKg
        }
        return min(2.5, max(0.5, (weight * 0.025 * 2.0).rounded() / 2.0))
    }

    private struct DatedSets {
        let at: Double
        let sets: [PlannedSet]
    }

    private static func datedHistory(_ sessions: [Session], exerciseId: String, before: Double) -> [DatedSets] {
        let sorted = sessions.filter { $0.startedAt < before }.sorted { $0.startedAt > $1.startedAt }
        var out: [DatedSets] = []
        for s in sorted {
            let sets = s.exercises
                .filter { $0.exerciseId == exerciseId }
                .flatMap { e in
                    e.sets.filter { $0.done && !$0.isWarmup && $0.reps > 0 && $0.effort == nil }
                        .map { PlannedSet(weight: $0.weight, reps: $0.reps) }
                }
            if !sets.isEmpty {
                out.append(DatedSets(at: s.startedAt, sets: sets))
            }
        }
        return out
    }

    public static func exerciseHistory(_ sessions: [Session], exerciseId: String, before: Double) -> [[PlannedSet]] {
        datedHistory(sessions, exerciseId: exerciseId, before: before).map(\.sets)
    }

    private static func bestScore(_ sets: [PlannedSet]) -> Double {
        sets.map { $0.weight > 0 ? RecoveryEngine.e1rm(weight: $0.weight, reps: $0.reps) : Double($0.reps) }.max() ?? 0
    }

    private static func topWeight(_ sets: [PlannedSet]) -> Double {
        sets.map(\.weight).max() ?? 0
    }

    public static func stuckWeeks(_ sessions: [Session], exerciseId: String, before: Double) -> Int {
        let h = datedHistory(sessions, exerciseId: exerciseId, before: before)
        guard h.count >= 3 else { return 0 }
        let top = topWeight(h[0].sets)
        guard top > 0 else { return 0 }
        var i = 0
        while i + 1 < h.count && topWeight(h[i + 1].sets) == top {
            i += 1
        }
        if i < 2 || bestScore(h[0].sets) > bestScore(h[i].sets) * 1.01 { return 0 }
        return Int(floor((h[0].at - h[i].at) / (7.0 * RecoveryEngine.dayMs)))
    }

    public static func suggest(
        history: [[PlannedSet]],
        equipment: Equipment,
        stuck: Int = 0,
        unit: WeightUnit = .kg
    ) -> Suggestion? {
        guard history.count >= minSessions else { return nil }
        let last = history[0]
        let prev = history[1]
        let older = history.count >= 3 ? history[2] : nil
        guard !last.isEmpty else { return nil }

        let firstReps = history.prefix(3).compactMap { $0.first?.reps }.sorted()
        let medianFirstReps = firstReps[firstReps.count / 2]
        let (low, high) = repRange(firstSetReps: medianFirstReps)
        let top = topWeight(last)
        let step = weightStep(weight: top, equipment: equipment, unit: unit)

        // Rule 1: Reset after two consecutive declines
        if let older, step > 0, bestScore(last) < bestScore(prev) && bestScore(prev) < bestScore(older) {
            let w = max(step, ((top * 0.9) / step).rounded() * step)
            return Suggestion(
                kind: .reset,
                sets: last.map { _ in PlannedSet(weight: w, reps: low) },
                head: UnitFormat.fmtWeight(w, unit: unit),
                detail: "reset"
            )
        }

        // Rule 2: Add weight when every top-weight set hit top of range
        let topSets = last.filter { $0.weight == top }
        if step > 0 && !topSets.isEmpty && topSets.allSatisfy({ $0.reps >= high }) {
            let w = top + step
            return Suggestion(
                kind: .weight,
                sets: last.map { _ in PlannedSet(weight: w, reps: low) },
                head: "+\(UnitFormat.fmtWeight(step, unit: unit))",
                detail: "hit \(high) on all"
            )
        }

        // Rule 3: Plateau micro-jump
        if stuck >= 2 && step > 0 {
            let m = microStep(weight: top, unit: unit)
            return Suggestion(
                kind: .weight,
                sets: last.map { $0.weight == top ? PlannedSet(weight: top + m, reps: $0.reps) : $0 },
                head: "+\(UnitFormat.fmtWeight(m, unit: unit))",
                detail: "stuck \(stuck) wk · or +1 rep"
            )
        }

        // Rule 4: Add a rep
        return Suggestion(
            kind: .reps,
            sets: last.map { s in
                let nextReps = step > 0 ? min(high, max(low, s.reps + 1)) : s.reps + 1
                return PlannedSet(weight: s.weight, reps: nextReps)
            },
            head: "+1 rep",
            detail: step > 0 ? "\(low)–\(high) range" : ""
        )
    }

    public static func suggestFor(
        sessions: [Session],
        exercise: Exercise?,
        before: Double,
        unit: WeightUnit = .kg
    ) -> Suggestion? {
        guard let exercise, !exercise.isToFailure else { return nil }
        return suggest(
            history: exerciseHistory(sessions, exerciseId: exercise.id, before: before),
            equipment: exercise.equipment,
            stuck: stuckWeeks(sessions, exerciseId: exercise.id, before: before),
            unit: unit
        )
    }

    public static func plannedSets(_ suggestion: Suggestion?, count: Int, defaultReps: Int) -> [PlannedSet] {
        guard count > 0 else { return [] }
        return (0..<count).map { i in
            if let s = suggestion, !s.sets.isEmpty {
                return s.sets[min(i, s.sets.count - 1)]
            }
            return PlannedSet(weight: 0, reps: defaultReps)
        }
    }

    public static func routineSetCount(
        sessions: [Session],
        routineId: String?,
        exerciseId: String,
        planned: Int
    ) -> Int {
        guard let routineId, !routineId.isEmpty else { return planned }
        for s in sessions.reversed() where s.routineId == routineId {
            let n = s.exercises
                .filter { $0.exerciseId == exerciseId }
                .flatMap { $0.sets.filter { $0.done && !$0.isWarmup && $0.tag != .drop } }
                .count
            if n > 0 { return n }
        }
        return planned
    }
}
