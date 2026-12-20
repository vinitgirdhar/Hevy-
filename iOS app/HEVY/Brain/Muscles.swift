import Foundation

public enum MuscleGroup: String, Codable, CaseIterable, Hashable, Sendable {
    case push, pull, legs, core

    public var label: String {
        switch self {
        case .push: "Push"
        case .pull: "Pull"
        case .legs: "Legs"
        case .core: "Core"
        }
    }
}

public enum BodySide: String, Codable, Hashable, Sendable {
    case front, back
}

public struct MuscleProfile: Hashable, Sendable {
    public let id: MuscleId
    public let name: String
    public let halfLife: Double
    public let capacity: Double
    public let group: MuscleGroup
    public let side: BodySide
}

public enum MuscleCatalog {
    /// Exact canonical order matching `MUSCLE_IDS` in `src/brain/muscles.ts`.
    public static let orderedIds: [MuscleId] = [
        .chest, .deltoids, .triceps,
        .upperBack, .trapezius, .biceps, .forearm,
        .lowerBack, .quadriceps, .hamstring, .gluteal, .adductors, .calves,
        .abs, .obliques,
    ]

    public static let profiles: [MuscleId: MuscleProfile] = [
        .chest: MuscleProfile(id: .chest, name: "Chest", halfLife: 24, capacity: 10, group: .push, side: .front),
        .deltoids: MuscleProfile(id: .deltoids, name: "Shoulders", halfLife: 20, capacity: 9, group: .push, side: .front),
        .triceps: MuscleProfile(id: .triceps, name: "Triceps", halfLife: 18, capacity: 8, group: .push, side: .back),
        .upperBack: MuscleProfile(id: .upperBack, name: "Lats & Upper Back", halfLife: 24, capacity: 11, group: .pull, side: .back),
        .trapezius: MuscleProfile(id: .trapezius, name: "Traps", halfLife: 20, capacity: 9, group: .pull, side: .back),
        .biceps: MuscleProfile(id: .biceps, name: "Biceps", halfLife: 18, capacity: 8, group: .pull, side: .front),
        .forearm: MuscleProfile(id: .forearm, name: "Forearms", halfLife: 14, capacity: 8, group: .pull, side: .front),
        .lowerBack: MuscleProfile(id: .lowerBack, name: "Lower Back", halfLife: 30, capacity: 7, group: .legs, side: .back),
        .quadriceps: MuscleProfile(id: .quadriceps, name: "Quads", halfLife: 30, capacity: 11, group: .legs, side: .front),
        .hamstring: MuscleProfile(id: .hamstring, name: "Hamstrings", halfLife: 30, capacity: 9, group: .legs, side: .back),
        .gluteal: MuscleProfile(id: .gluteal, name: "Glutes", halfLife: 28, capacity: 10, group: .legs, side: .back),
        .adductors: MuscleProfile(id: .adductors, name: "Adductors", halfLife: 24, capacity: 8, group: .legs, side: .front),
        .calves: MuscleProfile(id: .calves, name: "Calves", halfLife: 16, capacity: 8, group: .legs, side: .back),
        .abs: MuscleProfile(id: .abs, name: "Abs", halfLife: 14, capacity: 8, group: .core, side: .front),
        .obliques: MuscleProfile(id: .obliques, name: "Obliques", halfLife: 14, capacity: 8, group: .core, side: .front),
    ]

    private static let helpers: [MuscleId: [MuscleId]] = [
        .chest: [.triceps, .deltoids],
        .deltoids: [.triceps, .trapezius],
        .triceps: [],
        .upperBack: [.biceps, .forearm],
        .trapezius: [.forearm],
        .biceps: [.forearm],
        .forearm: [],
        .lowerBack: [.gluteal, .hamstring],
        .quadriceps: [.gluteal, .adductors],
        .hamstring: [.gluteal],
        .gluteal: [.hamstring],
        .adductors: [],
        .calves: [],
        .abs: [.obliques],
        .obliques: [.abs],
    ]

    public static func profile(_ id: MuscleId) -> MuscleProfile {
        profiles[id]!
    }

    public static func inferSecondary(primary: [MuscleId]) -> [MuscleId] {
        let primarySet = Set(primary)
        var seen = Set<MuscleId>()
        var result: [MuscleId] = []
        for m in primary {
            for helper in helpers[m] ?? [] {
                if !primarySet.contains(helper) && !seen.contains(helper) {
                    seen.insert(helper)
                    result.append(helper)
                }
            }
        }
        return result
    }
}
