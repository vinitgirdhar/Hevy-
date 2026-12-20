import Foundation

public struct SessionSummary: Hashable, Sendable {
    public let sets: Int
    public let reps: Int
    public let exercises: Int
    public let volume: Int
    public let durationMs: Double
    public let avgRestMs: Double?
}

public struct StreakInfo: Hashable, Sendable {
    public let current: Int
    public let best: Int
    public let thisWeek: Int
    public let goal: Int
}

public enum StatsMetric: String, CaseIterable, Hashable, Sendable, Identifiable {
    case sets, reps, exercises, volume, duration, rest

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .sets: "Sets"
        case .reps: "Repetitions"
        case .exercises: "Exercises"
        case .volume: "Volume"
        case .duration: "Duration"
        case .rest: "Avg Rest"
        }
    }
}

public struct SeriesPoint: Identifiable, Hashable, Sendable {
    public var id: Double { start }
    public let start: Double
    public let value: Double
}

public struct ExerciseBest: Hashable, Sendable {
    public let e1rm: Double
    public let weight: Double
    public let reps: Int
    public let at: Double
}

public struct ExerciseSessionRecord: Sendable {
    public let session: Session
    public let best: ExerciseBest
    public let sets: Int
}

public struct PreviousSetSample: Hashable, Sendable {
    public let weight: Double
    public let reps: Int
    public let effort: Int?
}

public enum StatsEngine {
    public static let dayMs: Double = RecoveryEngine.dayMs
    private static let maxRestMs: Double = 15 * 60 * 1000

    public static func startOfDay(_ t: Double, calendar: Calendar = .current) -> Double {
        let d = Date(timeIntervalSince1970: t / 1000.0)
        return calendar.startOfDay(for: d).timeIntervalSince1970 * 1000.0
    }

    /// Sunday 00:00:00 local time
    public static func startOfWeek(_ t: Double, calendar: Calendar = .current) -> Double {
        let d = Date(timeIntervalSince1970: t / 1000.0)
        let weekday = calendar.component(.weekday, from: d) // 1 = Sun ... 7 = Sat
        let offset = -(weekday - 1)
        let sunday = calendar.date(byAdding: .day, value: offset, to: calendar.startOfDay(for: d))!
        return sunday.timeIntervalSince1970 * 1000.0
    }

    public static func addDays(_ t: Double, _ n: Int, calendar: Calendar = .current) -> Double {
        let d = Date(timeIntervalSince1970: t / 1000.0)
        let shifted = calendar.date(byAdding: .day, value: n, to: d)!
        return shifted.timeIntervalSince1970 * 1000.0
    }

    public static func summarize(_ sessions: [Session]) -> SessionSummary {
        var sets = 0
        var reps = 0
        var volume = 0.0
        var durationMs = 0.0
        var exercises = Set<String>()
        var restSum = 0.0
        var restCount = 0

        for s in sessions {
            durationMs += max(0.0, (s.endedAt ?? s.startedAt) - s.startedAt)
            var times: [Double] = []
            for ex in s.exercises {
                for st in ex.sets where st.done {
                    sets += 1
                    reps += st.reps
                    volume += BodyweightMath.load(st) * Double(st.reps)
                    exercises.insert(ex.exerciseId)
                    if let ct = st.completedAt, ct != 0 {
                        times.append(ct)
                    }
                }
            }
            times.sort()
            if times.count >= 2 {
                for i in 1..<times.count {
                    let gap = times[i] - times[i - 1]
                    if gap > 0 && gap < maxRestMs {
                        restSum += gap
                        restCount += 1
                    }
                }
            }
        }
        return SessionSummary(
            sets: sets,
            reps: reps,
            exercises: exercises.count,
            volume: Int(volume.rounded()),
            durationMs: durationMs,
            avgRestMs: restCount > 0 ? restSum / Double(restCount) : nil
        )
    }

    public static func sessionsOnDay(_ sessions: [Session], day: Double) -> [Session] {
        let from = startOfDay(day)
        let to = addDays(from, 1)
        return sessions.filter { $0.startedAt >= from && $0.startedAt < to }
    }

    public static func weeklyStreak(_ sessions: [Session], goal: Int, now: Double) -> StreakInfo {
        let safeGoal = max(1, goal)
        var perWeek: [Double: Int] = [:]
        for s in sessions {
            perWeek[startOfWeek(s.startedAt), default: 0] += 1
        }
        let thisWeekStart = startOfWeek(now)
        let thisWeek = perWeek[thisWeekStart] ?? 0
        var current = thisWeek >= safeGoal ? 1 : 0
        var w = addDays(thisWeekStart, -7)
        while (perWeek[w] ?? 0) >= safeGoal {
            current += 1
            w = addDays(w, -7)
        }
        var best = 0
        var run = 0
        if let first = perWeek.keys.min() {
            var cur = first
            while cur <= thisWeekStart {
                if (perWeek[cur] ?? 0) >= safeGoal {
                    run += 1
                    if run > best { best = run }
                } else {
                    run = 0
                }
                cur = addDays(cur, 7)
            }
        }
        return StreakInfo(current: current, best: max(best, current), thisWeek: thisWeek, goal: goal)
    }

    public static func metricValue(_ sum: SessionSummary, _ m: StatsMetric) -> Double {
        switch m {
        case .sets: Double(sum.sets)
        case .reps: Double(sum.reps)
        case .exercises: Double(sum.exercises)
        case .volume: Double(sum.volume)
        case .duration: sum.durationMs / 60_000.0
        case .rest: (sum.avgRestMs ?? 0) / 1_000.0
        }
    }

    public static func series(
        _ sessions: [Session],
        metric: StatsMetric,
        buckets: Int,
        unit: SeriesUnit,
        now: Double
    ) -> [SeriesPoint] {
        let step = unit == .week ? 7 : 1
        let anchor = unit == .week ? startOfWeek(now) : startOfDay(now)
        var out: [SeriesPoint] = []
        for i in 0..<buckets {
            let start = addDays(anchor, -step * (buckets - 1 - i))
            let end = addDays(start, step)
            let inRange = sessions.filter { $0.startedAt >= start && $0.startedAt < end }
            out.append(SeriesPoint(start: start, value: metricValue(summarize(inRange), metric)))
        }
        return out
    }

    public enum SeriesUnit: String, CaseIterable, Sendable {
        case week, day
    }

    public static func exerciseHistory(_ sessions: [Session], exerciseId: String) -> [ExerciseSessionRecord] {
        var out: [ExerciseSessionRecord] = []
        for s in sessions {
            var best: ExerciseBest?
            var sets = 0
            for e in s.exercises where e.exerciseId == exerciseId {
                for st in e.sets where st.done && !st.isWarmup {
                    sets += 1
                    let v = RecoveryEngine.e1rm(weight: BodyweightMath.load(st), reps: st.reps)
                    if best == nil || v > best!.e1rm || (v == best!.e1rm && st.reps > best!.reps) {
                        best = ExerciseBest(e1rm: v, weight: st.weight, reps: st.reps, at: st.completedAt ?? s.startedAt)
                    }
                }
            }
            if let best {
                out.append(ExerciseSessionRecord(session: s, best: best, sets: sets))
            }
        }
        return out.sorted { $0.session.startedAt < $1.session.startedAt }
    }

    public static func sessionPRs(_ session: Session, all: [Session]) -> [String] {
        let earlier = all.filter { $0.startedAt < session.startedAt }
        var prs: [String] = []
        let earlierCompleted = RecoveryEngine.completedSets(earlier)
        for ex in session.exercises {
            var prev = 0.0
            for c in earlierCompleted where c.exerciseId == ex.exerciseId && !c.set.isWarmup {
                let v = RecoveryEngine.e1rm(weight: BodyweightMath.load(c.set), reps: c.set.reps)
                if v > prev { prev = v }
            }
            var nowBest = 0.0
            for st in ex.sets where st.done && !st.isWarmup {
                let v = RecoveryEngine.e1rm(weight: BodyweightMath.load(st), reps: st.reps)
                if v > nowBest { nowBest = v }
            }
            if nowBest > 0 && prev > 0 && nowBest > prev && !prs.contains(ex.exerciseId) {
                prs.append(ex.exerciseId)
            }
        }
        return prs
    }

    public static func previousSets(_ sessions: [Session], exerciseId: String, before: Double) -> [PreviousSetSample] {
        let sorted = sessions.filter { $0.startedAt < before }.sorted { $0.startedAt > $1.startedAt }
        guard let found = sorted.first(where: { s in
            s.exercises.contains { e in e.exerciseId == exerciseId && e.sets.contains { $0.done } }
        }) else {
            return []
        }
        return found.exercises
            .filter { $0.exerciseId == exerciseId }
            .flatMap { $0.sets.filter { $0.done && !$0.isWarmup } }
            .map { PreviousSetSample(weight: $0.weight, reps: $0.reps, effort: $0.effort) }
    }
}
