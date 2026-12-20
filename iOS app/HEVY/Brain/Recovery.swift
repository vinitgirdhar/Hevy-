import Foundation

public struct RecoveryProfile: Hashable, Sendable {
    public var age: Int?
    public var sex: BodyModel?
    public var experience: ExperienceLevel?
    public var weightKg: Double?

    public init(age: Int? = nil, sex: BodyModel? = nil, experience: ExperienceLevel? = nil, weightKg: Double? = nil) {
        self.age = age
        self.sex = sex
        self.experience = experience
        self.weightKg = weightKg
    }

    public static func from(_ p: Profile) -> RecoveryProfile {
        RecoveryProfile(age: p.age, sex: p.bodyModel, experience: p.experience, weightKg: p.weightKg)
    }
}

public enum MuscleState: String, Hashable, Sendable {
    case recovered
    case fatigued
    case depleted
    case fresh

    public var label: String {
        switch self {
        case .recovered: "Recovered"
        case .fatigued: "Fatigued"
        case .depleted: "Depleted"
        case .fresh: "Fresh"
        }
    }
}

public struct MuscleStatus: Identifiable, Hashable, Sendable {
    public let id: MuscleId
    public let name: String
    public let pct: Int
    public let state: MuscleState
    public let readyInH: Int
    public let lastTrained: Double?
    public let weeklySets: Double
    public let weeklyLoad: Int
}

public struct CompletedSet: Sendable {
    public let session: Session
    public let exerciseId: String
    public let set: SetEntry
    public let t: Double
}

public struct Calibration: Hashable, Sendable {
    public let done: Int
    public let needed: Int
    public let calibrated: Bool
}

public struct Readiness: Hashable, Sendable {
    public let label: String
    public let score: Int
    public let routineId: String?
}

public enum RecoveryEngine {
    public static let hourMs: Double = 3_600_000
    public static let dayMs: Double = 24 * hourMs
    public static let calibrationSessions: Int = 3

    private static let lookbackMs: Double = 7 * dayMs
    private static let secondaryWeight: Double = 0.5
    private static let defaultBodyweightKg: Double = 70
    private static let novelGapMs: Double = 28 * dayMs
    private static let novelFactor: Double = 1.3
    private static let calWindowMs: Double = 42 * dayMs

    private static let eccentricRegex: NSRegularExpression = try! NSRegularExpression(
        pattern: #"romanian|rdl|stiff leg|good morning|nordic|lunge|split squat|step up|deficit|pullover|fly(es)?\b|flyes|pec deck|glute ham|negative"#,
        options: [.caseInsensitive]
    )

    private static func clamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double {
        min(hi, max(lo, v))
    }

    private static func roles(_ ex: Exercise) -> [(MuscleId, Double)] {
        var out: [(MuscleId, Double)] = ex.primary.map { ($0, 1.0) }
        out.append(contentsOf: ex.secondary.map { ($0, secondaryWeight) })
        return out
    }

    public static func halfLifeScale(_ p: RecoveryProfile = RecoveryProfile()) -> Double {
        let age: Double = {
            guard let a = p.age, a != 0 else { return 1.0 }
            return clamp(1.0 + 0.012 * Double(a - 30), 0.94, 1.4)
        }()
        let sex: Double = p.sex == .female ? 0.9 : 1.0
        let xp: Double = switch p.experience {
        case .beginner: 1.15
        case .advanced: 0.9
        default: 1.0
        }
        return clamp(age * sex * xp, 0.75, 1.6)
    }

    public static func exerciseStress(_ name: String) -> Double {
        let range = NSRange(name.startIndex..., in: name)
        return eccentricRegex.firstMatch(in: name, options: [], range: range) != nil ? 1.15 : 1.0
    }

    public static func setTypeStress(_ set: SetEntry) -> Double {
        if set.tag == .drop { return 1.12 }
        if set.tag == .failure && set.effort == nil { return 1.12 }
        return 1.0
    }

    public static func ratingStress(_ rating: Int?) -> Double {
        switch rating {
        case 1: 0.86
        case 2: 0.93
        case 3: 1.0
        case 4: 1.07
        case 5: 1.15
        case 6: 1.24
        default: 1.0
        }
    }

    public static func e1rm(weight: Double, reps: Int) -> Double {
        guard reps > 0, weight > 0 else { return 0 }
        if reps == 1 { return weight }
        return weight * (1.0 + Double(min(reps, 15)) / 30.0)
    }

    public static func completedSets(
        _ sessions: [Session],
        from: Double = -.infinity,
        to: Double = .infinity
    ) -> [CompletedSet] {
        var out: [CompletedSet] = []
        for s in sessions {
            for e in s.exercises {
                for st in e.sets where st.done {
                    let t = st.completedAt ?? s.startedAt
                    if t > from && t <= to {
                        out.append(CompletedSet(session: s, exerciseId: e.exerciseId, set: st, t: t))
                    }
                }
            }
        }
        return out
    }

    public static func bestE1RMs(_ sessions: [Session], before: Double = .infinity) -> [String: Double] {
        var best: [String: Double] = [:]
        for item in completedSets(sessions, from: -.infinity, to: before) {
            if item.set.isWarmup { continue }
            // Parity: uses raw set.weight (not load(set))
            let v = e1rm(weight: item.set.weight, reps: item.set.reps)
            if v > (best[item.exerciseId] ?? 0) {
                best[item.exerciseId] = v
            }
        }
        return best
    }

    public static func setEffort(_ set: SetEntry, bestE1RM: Double) -> Double {
        if set.isWarmup || !EffortCatalog.hasWork(set) { return 0 }
        if let eff = set.effort, let meta = EffortCatalog.map[eff] {
            return meta.factor
        }
        if set.weight > 0 && bestE1RM > 0 {
            return clamp(0.55 + 0.5 * (e1rm(weight: set.weight, reps: set.reps) / bestE1RM), 0.5, 1.1)
        }
        return clamp(0.4 + Double(set.reps) / 20.0, 0.4, 1.0)
    }

    public static func muscleFatigue(
        sessions: [Session],
        exercises: [String: Exercise],
        at: Double,
        profile: RecoveryProfile = RecoveryProfile()
    ) -> [MuscleId: Double] {
        let best = bestE1RMs(sessions, before: at)
        let scale = halfLifeScale(profile)

        var dates: [String: [Double]] = [:]
        var firstEver: Double = .infinity
        for s in sessions {
            if s.startedAt < firstEver { firstEver = s.startedAt }
            for e in s.exercises where e.sets.contains(where: { $0.done }) {
                dates[e.exerciseId, default: []].append(s.startedAt)
            }
        }
        for key in dates.keys {
            dates[key]?.sort()
        }

        func isNovel(_ exerciseDates: [Double]?, _ sessionStart: Double) -> Bool {
            if sessionStart - firstEver < novelGapMs { return false }
            let prev = exerciseDates?.last(where: { $0 < sessionStart })
            guard let prev else { return true }
            return (sessionStart - prev) > novelGapMs
        }

        var f: [MuscleId: Double] = Dictionary(uniqueKeysWithValues: MuscleCatalog.orderedIds.map { ($0, 0.0) })
        for item in completedSets(sessions, from: at - lookbackMs, to: at) {
            guard let ex = exercises[item.exerciseId] else { continue }
            let novel = isNovel(dates[item.exerciseId], item.session.startedAt) ? novelFactor : 1.0
            let stress = setEffort(item.set, bestE1RM: best[item.exerciseId] ?? 0)
                * setTypeStress(item.set)
                * exerciseStress(ex.name)
                * ratingStress(item.session.rating)
                * novel
            for (m, w) in roles(ex) {
                let hl = MuscleCatalog.profile(m).halfLife * scale * hourMs
                f[m, default: 0] += w * stress * pow(2.0, -(at - item.t) / hl)
            }
        }
        return f
    }

    public static func stateFor(pct: Int) -> MuscleState {
        if pct >= 80 { return .recovered }
        if pct >= 50 { return .fatigued }
        return .depleted
    }

    public static func calibration(_ sessions: [Session]) -> Calibration {
        let done = sessions.filter { s in
            guard let end = s.endedAt, end != 0 else { return false }
            return s.exercises.contains { e in e.sets.contains { $0.done && !$0.isWarmup } }
        }.count
        return Calibration(done: min(done, calibrationSessions), needed: calibrationSessions, calibrated: done >= calibrationSessions)
    }

    public static func personalCapacity(
        sessions: [Session],
        exercises: [String: Exercise],
        at: Double
    ) -> [MuscleId: Double] {
        var perSession: [MuscleId: [Double]] = Dictionary(uniqueKeysWithValues: MuscleCatalog.orderedIds.map { ($0, []) })
        for s in sessions {
            if s.startedAt > at || s.startedAt < at - calWindowMs { continue }
            var sessionLoad: [MuscleId: Double] = Dictionary(uniqueKeysWithValues: MuscleCatalog.orderedIds.map { ($0, 0.0) })
            for e in s.exercises {
                guard let ex = exercises[e.exerciseId] else { continue }
                let working = Double(e.sets.filter { $0.done && !$0.isWarmup }.count)
                if working == 0 { continue }
                for (m, w) in roles(ex) {
                    sessionLoad[m, default: 0] += w * working
                }
            }
            for m in MuscleCatalog.orderedIds {
                if let val = sessionLoad[m], val > 0 {
                    perSession[m, default: []].append(val)
                }
            }
        }
        var caps: [MuscleId: Double] = [:]
        for m in MuscleCatalog.orderedIds {
            let base = MuscleCatalog.profile(m).capacity
            let xs = (perSession[m] ?? []).sorted()
            if xs.count < 2 {
                caps[m] = base
            } else {
                // Parity: upper-middle median xs[xs.count / 2]
                let median = xs[xs.count / 2]
                caps[m] = clamp(median * 1.25, base * 0.6, base * 1.6)
            }
        }
        return caps
    }

    public static func analyzeMuscles(
        sessions: [Session],
        exercises: [String: Exercise],
        at: Double,
        profile: RecoveryProfile = RecoveryProfile()
    ) -> [MuscleStatus] {
        let fatigue = muscleFatigue(sessions: sessions, exercises: exercises, at: at, profile: profile)
        let scale = halfLifeScale(profile)
        let bw = profile.weightKg ?? defaultBodyweightKg
        let caps = personalCapacity(sessions: sessions, exercises: exercises, at: at)

        var last: [MuscleId: Double] = [:]
        var weeklySets: [MuscleId: Double] = Dictionary(uniqueKeysWithValues: MuscleCatalog.orderedIds.map { ($0, 0.0) })
        var weeklyLoad: [MuscleId: Double] = Dictionary(uniqueKeysWithValues: MuscleCatalog.orderedIds.map { ($0, 0.0) })

        for item in completedSets(sessions, from: -.infinity, to: at) {
            guard let ex = exercises[item.exerciseId], !item.set.isWarmup else { continue }
            for m in ex.primary {
                if item.t > (last[m] ?? 0) {
                    last[m] = item.t
                }
            }
            if item.t <= at - lookbackMs { continue }
            let setLoad = BodyweightMath.load(item.set)
            let effWeight = setLoad > 0 ? setLoad : bw
            for (m, w) in roles(ex) {
                weeklySets[m, default: 0] += w
                weeklyLoad[m, default: 0] += w * effWeight * Double(item.set.reps)
            }
        }

        return MuscleCatalog.orderedIds.map { id in
            let prof = MuscleCatalog.profile(id)
            let cap = caps[id] ?? prof.capacity
            let ratio = (fatigue[id] ?? 0) / cap
            let pct = Int((100.0 * (1.0 - min(1.0, ratio))).rounded())
            let untouched = ratio < 0.02
            let state: MuscleState = untouched ? .fresh : stateFor(pct: pct)
            let readyInH: Int = ratio <= 0.2 ? 0 : Int(ceil(prof.halfLife * scale * log2(ratio / 0.2)))
            let ws = ((weeklySets[id] ?? 0) * 10.0).rounded() / 10.0
            let wl = Int((weeklyLoad[id] ?? 0).rounded())
            return MuscleStatus(
                id: id,
                name: prof.name,
                pct: pct,
                state: state,
                readyInH: readyInH,
                lastTrained: last[id],
                weeklySets: ws,
                weeklyLoad: wl
            )
        }
    }

    public static func suggestNext(
        statuses: [MuscleStatus],
        routines: [Routine],
        exercises: [String: Exercise],
        calibrated: Bool = true
    ) -> Readiness? {
        guard calibrated else { return nil }
        let pctMap = Dictionary(uniqueKeysWithValues: statuses.map { ($0.id, $0.pct) })
        var best: Readiness?
        for r in routines {
            var sum = 0.0
            var weight = 0.0
            for re in r.exercises {
                guard let ex = exercises[re.exerciseId] else { continue }
                for (m, w) in roles(ex) {
                    sum += Double(pctMap[m] ?? 100) * w * Double(re.sets)
                    weight += w * Double(re.sets)
                }
            }
            guard weight > 0 else { continue }
            let score = Int((sum / weight).rounded())
            if best == nil || score > best!.score {
                best = Readiness(label: r.name, score: score, routineId: r.id)
            }
        }
        if let best { return best }

        let groups: [MuscleGroup] = [.legs, .push, .pull, .core]
        let scored: [(Int, Readiness)] = groups.enumerated().map { idx, g in
            let ms = statuses.filter { MuscleCatalog.profile($0.id).group == g }
            let avg = ms.isEmpty ? 100 : Int((Double(ms.reduce(0) { $0 + $1.pct }) / Double(ms.count)).rounded())
            return (idx, Readiness(label: g.label, score: avg, routineId: nil))
        }
        return scored.sorted { a, b in
            if a.1.score != b.1.score { return a.1.score > b.1.score }
            return a.0 < b.0
        }.first?.1
    }
}
