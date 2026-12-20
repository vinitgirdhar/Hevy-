import Foundation

public struct MuscleRegion: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
}

public struct RegionShare: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let sets: Double
    public let share: Double
}

public enum RegionEngine {
    public static let regions: [MuscleId: [MuscleRegion]] = [
        .chest: [
            MuscleRegion(id: "upper", name: "Upper chest"),
            MuscleRegion(id: "mid", name: "Middle chest"),
            MuscleRegion(id: "lower", name: "Lower chest"),
        ],
        .deltoids: [
            MuscleRegion(id: "front", name: "Front delts"),
            MuscleRegion(id: "side", name: "Side delts"),
            MuscleRegion(id: "rear", name: "Rear delts"),
        ],
        .upperBack: [
            MuscleRegion(id: "lats", name: "Lats"),
            MuscleRegion(id: "mid", name: "Mid back"),
        ],
        .abs: [
            MuscleRegion(id: "upper", name: "Upper abs"),
            MuscleRegion(id: "lower", name: "Lower abs"),
        ],
    ]

    private static func matches(_ pattern: String, in text: String) -> Bool {
        text.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
    }

    public static func regionSplit(muscle: MuscleId, exerciseName: String) -> [String: Double]? {
        let normalized = " " + exerciseName.lowercased().replacingOccurrences(of: "-", with: " ").replacingOccurrences(of: "_", with: " ") + " "
        switch muscle {
        case .chest:
            if matches(#"decline push ?ups?"#, in: normalized) { return ["upper": 0.7, "mid": 0.3] }
            if matches(#"incline push ?ups?|high to low|decline|dips?\b"#, in: normalized) { return ["lower": 0.7, "mid": 0.3] }
            if matches(#"incline|low to high|reverse grip bench|landmine press"#, in: normalized) { return ["upper": 0.7, "mid": 0.3] }
            return ["mid": 0.6, "upper": 0.2, "lower": 0.2]
        case .deltoids:
            if matches(#"rear|face pull|reverse (pec|fly)|pull apart"#, in: normalized) { return ["rear": 0.85, "side": 0.15] }
            if matches(#"lateral|upright row|\by raise|side raise"#, in: normalized) { return ["side": 0.85, "front": 0.15] }
            if matches(#"front raise|plate raise"#, in: normalized) { return ["front": 0.9, "side": 0.1] }
            if matches(#"press|push ?press|arnold|military|thruster|jerk"#, in: normalized) { return ["front": 0.7, "side": 0.3] }
            if matches(#"row|pull"#, in: normalized) { return ["rear": 0.7, "side": 0.3] }
            return ["front": 0.7, "side": 0.3]
        case .upperBack:
            if matches(#"pulldown|pull ?ups?|chin ?ups?|pullover|straight arm|\blat\b|muscle up"#, in: normalized) { return ["lats": 0.75, "mid": 0.25] }
            if matches(#"face pull|reverse fly|rear delt|pull apart|shrug"#, in: normalized) { return ["mid": 0.9, "lats": 0.1] }
            if matches(#"row"#, in: normalized) { return ["mid": 0.6, "lats": 0.4] }
            return ["lats": 0.5, "mid": 0.5]
        case .abs:
            if matches(#"leg raise|knee raise|reverse crunch|flutter|mountain|scissor|toes to bar|hanging"#, in: normalized) { return ["lower": 0.8, "upper": 0.2] }
            if matches(#"crunch|sit ?ups?|v ?ups?"#, in: normalized) { return ["upper": 0.75, "lower": 0.25] }
            return ["upper": 0.5, "lower": 0.5]
        default:
            return nil
        }
    }

    public static func regionShares(
        muscle: MuscleId,
        sessions: [Session],
        exercises: [String: Exercise],
        at: Double,
        days: Double = 28
    ) -> [RegionShare]? {
        guard let regs = regions[muscle] else { return nil }
        var tally: [String: Double] = Dictionary(uniqueKeysWithValues: regs.map { ($0.id, 0.0) })
        let from = at - days * RecoveryEngine.dayMs
        for s in sessions {
            if s.startedAt < from || s.startedAt > at { continue }
            for e in s.exercises {
                guard let ex = exercises[e.exerciseId] else { continue }
                let role: Double = ex.primary.contains(muscle) ? 1.0 : (ex.secondary.contains(muscle) ? 0.5 : 0.0)
                if role == 0 { continue }
                let sets = Double(e.sets.filter { $0.done && !$0.isWarmup }.count)
                guard sets > 0, let split = regionSplit(muscle: muscle, exerciseName: ex.name) else { continue }
                for (r, w) in split where tally[r] != nil {
                    tally[r, default: 0] += sets * role * w
                }
            }
        }
        let total = tally.values.reduce(0, +)
        return regs.map { r in
            let v = tally[r.id] ?? 0
            return RegionShare(id: r.id, name: r.name, sets: v, share: total > 0 ? v / total : 0)
        }
    }

    public static func exercisesFor(
        muscle: MuscleId,
        region: String,
        list: [Exercise],
        staples: Set<String>
    ) -> [Exercise] {
        list.enumerated()
            .filter { _, e in
                e.primary.contains(muscle) && (regionSplit(muscle: muscle, exerciseName: e.name)?[region] ?? 0) >= 0.6
            }
            .sorted { a, b in
                let sa = staples.contains(a.element.id) ? 1 : 0
                let sb = staples.contains(b.element.id) ? 1 : 0
                if sa != sb { return sa > sb }
                return a.offset < b.offset
            }
            .map(\.element)
    }
}
