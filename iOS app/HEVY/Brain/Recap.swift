import Foundation

public struct RecapRing: Hashable, Sendable {
    public let value: Int
    public let ratio: Double?
}

public struct RecapMuscle: Identifiable, Hashable, Sendable {
    public let id: MuscleId
    public let name: String
    public let today: Double
    public let weekBefore: Double
    public let readyAt: Double
}

public struct RecapExerciseHistory: Hashable, Sendable {
    public let lastTop: Double?
    public let bestBefore: Double
}

public struct RecapBest: Hashable, Sendable {
    public let exerciseId: String
    public let set: SetEntry
    public let e1rm: Double
}

public struct WorkoutRecap: Sendable {
    public let volume: RecapRing
    public let sets: RecapRing
    public let reps: RecapRing
    public let nth: Int
    public let muscles: [RecapMuscle]
    public let history: [String: RecapExerciseHistory]
    public let best: RecapBest?
}

public enum RecapEngine {
    public static let weeklyTarget: Double = 10

    public static func setE1rm(_ set: SetEntry) -> Double {
        set.reps > 0 ? RecoveryEngine.e1rm(weight: BodyweightMath.load(set), reps: set.reps) : 0
    }

    private static func isSameWorkout(_ a: Session, _ b: Session) -> Bool {
        if let ar = a.routineId, !ar.isEmpty { return ar == b.routineId }
        return a.name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            == b.name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }

    public static func workoutRecap(
        session s: Session,
        all: [Session],
        exercises: [String: Exercise],
        profile: RecoveryProfile = RecoveryProfile()
    ) -> WorkoutRecap {
        let earlier = all
            .filter { $0.id != s.id && $0.startedAt < s.startedAt && isSameWorkout($0, s) }
            .sorted { $0.startedAt > $1.startedAt }
        let nowSum = StatsEngine.summarize([s])
        let lastSum = earlier.first.map { StatsEngine.summarize([$0]) }

        func makeRing(_ v: Int, _ prev: Int?) -> RecapRing {
            if let prev, prev != 0 {
                return RecapRing(value: v, ratio: Double(v) / Double(prev))
            }
            return RecapRing(value: v, ratio: nil)
        }

        func tallySets(_ sess: Session, into map: inout [MuscleId: Double]) {
            for ex in sess.exercises {
                guard let e = exercises[ex.exerciseId] else { continue }
                let n = Double(ex.sets.filter { $0.done && !$0.isWarmup }.count)
                if n == 0 { continue }
                for m in e.primary { map[m, default: 0] += n }
                for m in e.secondary { map[m, default: 0] += n / 2.0 }
            }
        }

        var tally: [MuscleId: Double] = [:]
        tallySets(s, into: &tally)

        var weekBefore: [MuscleId: Double] = [:]
        let wk = StatsEngine.startOfWeek(s.startedAt)
        for x in all where x.id != s.id && x.startedAt < s.startedAt && StatsEngine.startOfWeek(x.startedAt) == wk {
            tallySets(x, into: &weekBefore)
        }

        let end = s.endedAt ?? s.startedAt
        let statuses = RecoveryEngine.analyzeMuscles(
            sessions: all.filter { $0.startedAt <= s.startedAt },
            exercises: exercises,
            at: end,
            profile: profile
        )
        let statusMap = Dictionary(uniqueKeysWithValues: statuses.map { ($0.id, $0) })

        var best: RecapBest?
        for ex in s.exercises {
            for st in ex.sets where st.done {
                let est = setE1rm(st)
                if est > (best?.e1rm ?? 0) {
                    best = RecapBest(exerciseId: ex.exerciseId, set: st, e1rm: est)
                }
            }
        }

        var history: [String: RecapExerciseHistory] = [:]
        let before = all.filter { $0.id != s.id && $0.startedAt < s.startedAt }.sorted { $0.startedAt > $1.startedAt }
        for ex in s.exercises {
            if history[ex.exerciseId] != nil { continue }
            var lastTop: Double?
            var bestBefore = 0.0
            for x in before {
                let tops = x.exercises
                    .filter { $0.exerciseId == ex.exerciseId }
                    .flatMap { $0.sets.filter { $0.done && !$0.isWarmup }.map(setE1rm) }
                guard let top = tops.max() else { continue }
                if lastTop == nil { lastTop = top }
                bestBefore = max(bestBefore, top)
            }
            history[ex.exerciseId] = RecapExerciseHistory(lastTop: lastTop, bestBefore: bestBefore)
        }

        // Preserve insertion order for ties using MuscleCatalog.orderedIds
        let ranked = MuscleCatalog.orderedIds
            .compactMap { id -> (MuscleId, Double)? in
                guard let n = tally[id], n >= 1 else { return nil }
                return (id, n)
            }
            .enumerated()
            .sorted { a, b in
                if a.element.1 != b.element.1 { return a.element.1 > b.element.1 }
                return a.offset < b.offset
            }
            .prefix(6)
            .map { _, pair in
                let (id, n) = pair
                return RecapMuscle(
                    id: id,
                    name: MuscleCatalog.profile(id).name,
                    today: n,
                    weekBefore: weekBefore[id] ?? 0,
                    readyAt: end + Double(statusMap[id]?.readyInH ?? 0) * RecoveryEngine.hourMs
                )
            }

        return WorkoutRecap(
            volume: makeRing(nowSum.volume, lastSum?.volume),
            sets: makeRing(nowSum.sets, lastSum?.sets),
            reps: makeRing(nowSum.reps, lastSum?.reps),
            nth: earlier.count + 1,
            muscles: ranked,
            history: history,
            best: best
        )
    }
}
