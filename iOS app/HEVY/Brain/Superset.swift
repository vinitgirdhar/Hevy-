import Foundation

public struct SupersetPick: Identifiable, Hashable, Sendable {
    public let id: String
    public let reason: String
}

public enum SupersetEngine {
    private static let opposite: [MuscleId: [MuscleId]] = [
        .chest: [.upperBack],
        .upperBack: [.chest, .deltoids],
        .deltoids: [.upperBack],
        .trapezius: [.chest],
        .biceps: [.triceps],
        .triceps: [.biceps],
        .forearm: [.triceps],
        .quadriceps: [.hamstring],
        .hamstring: [.quadriceps],
        .gluteal: [.quadriceps, .abs],
        .adductors: [.gluteal],
        .calves: [.abs],
        .abs: [.lowerBack, .calves],
        .obliques: [.lowerBack],
        .lowerBack: [.abs],
    ]

    private static func pairedBefore(baseId: String, sessions: [Session]) -> [String: Int] {
        var out: [String: Int] = [:]
        for s in sessions {
            var owner: [String: String] = [:]
            for e in s.exercises {
                for st in e.sets { owner[st.id] = e.exerciseId }
            }
            for e in s.exercises {
                for st in e.sets {
                    if let pw = st.pairedWith, owner[pw] == baseId, e.exerciseId != baseId {
                        out[e.exerciseId, default: 0] += 1
                    }
                }
            }
        }
        return out
    }

    private static func familiarity(sessions: [Session]) -> [String: Int] {
        var out: [String: Int] = [:]
        for s in sessions {
            for id in Set(s.exercises.map(\.exerciseId)) {
                out[id, default: 0] += 1
            }
        }
        return out
    }

    private static func muscleNames(_ ms: [MuscleId]) -> String {
        var seen = Set<String>()
        var out: [String] = []
        for m in ms {
            let n = MuscleCatalog.profile(m).name
            if !seen.contains(n) {
                seen.insert(n)
                out.append(n)
            }
        }
        return out.joined(separator: " & ")
    }

    public static func supersetPicks(
        base: Exercise,
        library: [Exercise],
        inWorkout: [String] = [],
        sessions: [Session] = [],
        staples: Set<String> = ExerciseCatalog.shared.stapleIds,
        limit: Int = 6
    ) -> [SupersetPick] {
        let inWorkoutSet = Set(inWorkout)
        let before = pairedBefore(baseId: base.id, sessions: sessions)
        let used = familiarity(sessions: sessions)
        let want = Set(base.primary.flatMap { opposite[$0] ?? [] })
        let main = Set(base.primary.first.flatMap { opposite[$0] } ?? [])
        let own = Set(base.primary)

        var scored: [(id: String, reason: String, score: Int, name: String)] = []
        for c in library where c.id != base.id {
            let times = before[c.id] ?? 0
            let opp = c.primary.filter { want.contains($0) }
            let clash = c.primary.contains { own.contains($0) }
            var score = 0
            var reason = ""

            if times > 0 {
                score += 100 + times * 10
                reason = times > 1 ? "You’ve paired these \(times) times" : "You’ve paired these before"
            }
            if !opp.isEmpty {
                score += opp.contains(where: { main.contains($0) }) ? 55 : 40
                if reason.isEmpty {
                    reason = "Opposite muscles: \(muscleNames(base.primary)) ↔ \(muscleNames(opp))"
                }
            } else if !clash && !c.primary.isEmpty {
                score += 8
                if reason.isEmpty {
                    reason = "Different muscle: \(muscleNames(c.primary))"
                }
            }
            if clash && times == 0 { score -= 60 }
            if inWorkoutSet.contains(c.id) {
                score += 20
                if !reason.isEmpty && times == 0 {
                    reason = "\(reason) · in this workout"
                } else if reason.isEmpty {
                    reason = "In this workout"
                }
            }
            if c.equipment == base.equipment && c.equipment != .barbell {
                score += 10
                if times == 0 && !opp.isEmpty && !inWorkoutSet.contains(c.id) {
                    reason += " · same \(c.equipment == .bodyweight ? "spot" : c.equipment.rawValue)"
                }
            }
            if c.equipment == .barbell { score -= 35 }
            if staples.contains(c.id) { score += 25 }
            if c.name.range(of: #"^band\b"#, options: [.regularExpression, .caseInsensitive]) != nil { score -= 12 }
            score += min(12, (used[c.id] ?? 0) * 2)

            if score > 0 && !reason.isEmpty {
                scored.append((c.id, reason, score, c.name))
            }
        }

        scored.sort { a, b in
            if a.score != b.score { return a.score > b.score }
            return a.name.localizedStandardCompare(b.name) == .orderedAscending
        }
        return scored.prefix(limit).map { SupersetPick(id: $0.id, reason: $0.reason) }
    }
}
