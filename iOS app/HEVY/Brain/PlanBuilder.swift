import Foundation

public enum PlanSlot: String, Codable, CaseIterable, Hashable, Sendable {
    case squat, hinge, hpush, incline, vpush, hpull, vpull, lunge
    case kneeExt, kneeFlex, calf, biceps, triceps, lateral, rear, chestIso, core, traps, glute
}

public struct SlotRef: Hashable, Sendable {
    public let slot: PlanSlot
    public let main: Bool

    public init(_ slot: PlanSlot, main: Bool = false) {
        self.slot = slot
        self.main = main
    }
}

public struct DayTemplate: Hashable, Sendable {
    public let name: String
    public let slots: [SlotRef]
}

public enum ProgramId: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case fullBody = "full-body"
    case upperLower = "upper-lower"
    case ppl = "ppl"
    case hybrid = "hybrid"
    case bodyPart = "body-part"

    public var id: String { rawValue }
}

public struct TrainingProgram: Identifiable, Hashable, Sendable {
    public let id: ProgramId
    public let name: String
    public let blurb: String
    public let days: [Int: [DayTemplate]]
    public let bestFor: [ExperienceLevel]
}

public enum PlanFocus: String, CaseIterable, Hashable, Sendable, Identifiable {
    case chest, back, shoulders, arms, legs, glutes, core

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .chest: "Chest"
        case .back: "Back"
        case .shoulders: "Shoulders"
        case .arms: "Arms"
        case .legs: "Legs"
        case .glutes: "Glutes"
        case .core: "Core"
        }
    }
}

public enum PlanGear: String, CaseIterable, Hashable, Sendable, Identifiable {
    case gym, dumbbells, bodyweight

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .gym: "Full gym"
        case .dumbbells: "Dumbbells only"
        case .bodyweight: "Bodyweight only"
        }
    }

    public var allowedEquipment: Set<Equipment> {
        switch self {
        case .gym: Set(Equipment.allCases)
        case .dumbbells: [.dumbbell, .bodyweight, .kettlebell]
        case .bodyweight: [.bodyweight]
        }
    }
}

public struct PlanInput: Hashable, Sendable {
    public var days: Int
    public var goal: TrainingGoal
    public var experience: ExperienceLevel
    public var gear: PlanGear
    public var minutes: Int
    public var focus: PlanFocus?
    public var program: ProgramId?
    public var swaps: [String: Int]

    public init(
        days: Int = 4,
        goal: TrainingGoal = .muscle,
        experience: ExperienceLevel = .intermediate,
        gear: PlanGear = .gym,
        minutes: Int = 60,
        focus: PlanFocus? = nil,
        program: ProgramId? = nil,
        swaps: [String: Int] = [:]
    ) {
        self.days = days
        self.goal = goal
        self.experience = experience
        self.gear = gear
        self.minutes = minutes
        self.focus = focus
        self.program = program
        self.swaps = swaps
    }
}

public struct PlanItem: Identifiable, Hashable, Sendable {
    public var id: String { key }
    public let key: String
    public let slot: PlanSlot
    public let main: Bool
    public let exerciseId: String
    public let sets: Int
    public let reps: Int
    public let alternatives: Int
}

public struct PlanDay: Identifiable, Hashable, Sendable {
    public var id: String { name }
    public let name: String
    public let items: [PlanItem]
    public let minutes: Int
}

public struct BuiltPlan: Sendable {
    public let program: TrainingProgram
    public let days: [PlanDay]
    public let weeklySets: [MuscleId: Double]
}

public enum PlanBuilder {
    private static let minPerSet: Double = 2.5
    private static let routineColors: [RoutineColor] = [.yellow, .blue, .green, .red, .purple, .orange]

    private static let fullA = DayTemplate(name: "Full Body A", slots: [
        SlotRef(.squat, main: true), SlotRef(.hpush, main: true), SlotRef(.hpull, main: true),
        SlotRef(.kneeFlex), SlotRef(.lateral), SlotRef(.core),
    ])
    private static let fullB = DayTemplate(name: "Full Body B", slots: [
        SlotRef(.hinge, main: true), SlotRef(.vpush, main: true), SlotRef(.vpull, main: true),
        SlotRef(.lunge), SlotRef(.biceps), SlotRef(.triceps),
    ])
    private static let fullC = DayTemplate(name: "Full Body C", slots: [
        SlotRef(.squat, main: true), SlotRef(.incline, main: true), SlotRef(.hpull, main: true),
        SlotRef(.glute), SlotRef(.rear), SlotRef(.core),
    ])
    private static let upperA = DayTemplate(name: "Upper A", slots: [
        SlotRef(.hpush, main: true), SlotRef(.hpull, main: true),
        SlotRef(.vpush), SlotRef(.vpull), SlotRef(.lateral), SlotRef(.triceps), SlotRef(.biceps),
    ])
    private static let upperB = DayTemplate(name: "Upper B", slots: [
        SlotRef(.vpush, main: true), SlotRef(.vpull, main: true),
        SlotRef(.incline), SlotRef(.hpull), SlotRef(.rear), SlotRef(.biceps), SlotRef(.triceps),
    ])
    private static let lowerA = DayTemplate(name: "Lower A", slots: [
        SlotRef(.squat, main: true), SlotRef(.hinge, main: true),
        SlotRef(.kneeExt), SlotRef(.kneeFlex), SlotRef(.calf), SlotRef(.core),
    ])
    private static let lowerB = DayTemplate(name: "Lower B", slots: [
        SlotRef(.hinge, main: true), SlotRef(.lunge, main: true),
        SlotRef(.squat), SlotRef(.kneeFlex), SlotRef(.glute), SlotRef(.calf),
    ])
    private static let pushA = DayTemplate(name: "Push", slots: [
        SlotRef(.hpush, main: true), SlotRef(.vpush, main: true),
        SlotRef(.incline), SlotRef(.lateral), SlotRef(.chestIso), SlotRef(.triceps),
    ])
    private static let pullA = DayTemplate(name: "Pull", slots: [
        SlotRef(.vpull, main: true), SlotRef(.hpull, main: true),
        SlotRef(.hpull), SlotRef(.rear), SlotRef(.biceps), SlotRef(.traps),
    ])
    private static let legsA = DayTemplate(name: "Legs", slots: [
        SlotRef(.squat, main: true), SlotRef(.hinge, main: true),
        SlotRef(.lunge), SlotRef(.kneeExt), SlotRef(.kneeFlex), SlotRef(.calf),
    ])
    private static let pushB = DayTemplate(name: "Push B", slots: [
        SlotRef(.vpush, main: true), SlotRef(.incline, main: true),
        SlotRef(.hpush), SlotRef(.lateral), SlotRef(.triceps), SlotRef(.triceps),
    ])
    private static let pullB = DayTemplate(name: "Pull B", slots: [
        SlotRef(.hpull, main: true), SlotRef(.vpull, main: true),
        SlotRef(.rear), SlotRef(.biceps), SlotRef(.biceps), SlotRef(.core),
    ])
    private static let legsB = DayTemplate(name: "Legs B", slots: [
        SlotRef(.hinge, main: true), SlotRef(.squat, main: true),
        SlotRef(.glute), SlotRef(.kneeFlex), SlotRef(.calf), SlotRef(.core),
    ])

    public static let programs: [TrainingProgram] = [
        TrainingProgram(
            id: .fullBody,
            name: "Full Body",
            blurb: "Every muscle 2–3× a week. Best start for beginners and busy weeks.",
            days: [2: [fullA, fullB], 3: [fullA, fullB, fullC]],
            bestFor: [.beginner, .intermediate]
        ),
        TrainingProgram(
            id: .upperLower,
            name: "Upper / Lower",
            blurb: "Each muscle twice a week with room to recover. The all-round favourite.",
            days: [2: [upperA, lowerA], 4: [upperA, lowerA, upperB, lowerB]],
            bestFor: [.beginner, .intermediate, .advanced]
        ),
        TrainingProgram(
            id: .ppl,
            name: "Push / Pull / Legs",
            blurb: "Grouped by movement. 3 days = once a week, 6 days = twice a week.",
            days: [3: [pushA, pullA, legsA], 6: [pushA, pullA, legsA, pushB, pullB, legsB]],
            bestFor: [.intermediate, .advanced]
        ),
        TrainingProgram(
            id: .hybrid,
            name: "Upper / Lower + PPL",
            blurb: "Strength-leaning upper/lower days plus a volume push/pull/legs block.",
            days: [5: [upperA, lowerA, pushA, pullA, legsA]],
            bestFor: [.intermediate, .advanced]
        ),
        TrainingProgram(
            id: .bodyPart,
            name: "Body-part Split",
            blurb: "One area per day, lots of volume per session. Classic bodybuilding layout.",
            days: [5: [
                DayTemplate(name: "Chest", slots: [SlotRef(.hpush, main: true), SlotRef(.incline, main: true), SlotRef(.chestIso), SlotRef(.hpush), SlotRef(.triceps)]),
                DayTemplate(name: "Back", slots: [SlotRef(.vpull, main: true), SlotRef(.hpull, main: true), SlotRef(.hpull), SlotRef(.rear), SlotRef(.traps)]),
                DayTemplate(name: "Legs", slots: [SlotRef(.squat, main: true), SlotRef(.hinge, main: true), SlotRef(.kneeExt), SlotRef(.kneeFlex), SlotRef(.calf)]),
                DayTemplate(name: "Shoulders", slots: [SlotRef(.vpush, main: true), SlotRef(.lateral), SlotRef(.rear), SlotRef(.lateral), SlotRef(.traps)]),
                DayTemplate(name: "Arms & Core", slots: [SlotRef(.biceps), SlotRef(.triceps), SlotRef(.biceps), SlotRef(.triceps), SlotRef(.core)]),
            ]],
            bestFor: [.advanced]
        ),
    ]

    public static let slotExercises: [PlanSlot: [String]] = [
        .squat: ["squat", "front-squat", "hack-squat", "leg-press", "goblet-squat", "bulgarian-split-squat"],
        .hinge: ["deadlift", "romanian-deadlift", "hip-thrust", "back-extension"],
        .hpush: ["bench-press", "db-bench-press", "machine-chest-press", "dips", "push-up"],
        .incline: ["incline-bench-press", "incline-db-press", "push-up"],
        .vpush: ["overhead-press", "db-shoulder-press", "arnold-press", "push-up"],
        .hpull: ["barbell-row", "seated-cable-row", "db-row", "t-bar-row"],
        .vpull: ["pull-up", "lat-pulldown", "straight-arm-pulldown"],
        .lunge: ["bulgarian-split-squat", "walking-lunge", "goblet-squat"],
        .kneeExt: ["leg-extension", "goblet-squat", "walking-lunge"],
        .kneeFlex: ["leg-curl", "seated-leg-curl", "romanian-deadlift", "back-extension"],
        .calf: ["standing-calf-raise", "seated-calf-raise"],
        .biceps: ["barbell-curl", "db-curl", "incline-db-curl", "hammer-curl", "cable-curl", "preacher-curl"],
        .triceps: ["tricep-pushdown", "overhead-tricep-ext", "skull-crusher", "close-grip-bench", "dips"],
        .lateral: ["lateral-raise", "cable-lateral-raise", "upright-row"],
        .rear: ["face-pull", "rear-delt-fly"],
        .chestIso: ["cable-fly", "pec-deck", "push-up"],
        .core: ["hanging-leg-raise", "cable-crunch", "ab-wheel", "plank", "crunch"],
        .traps: ["shrug", "upright-row"],
        .glute: ["hip-thrust", "abductor-machine", "bulgarian-split-squat"],
    ]

    public static let focusSlots: [PlanFocus: (trigger: [PlanSlot], extra: PlanSlot)] = [
        .chest: ([.hpush, .incline], .chestIso),
        .back: ([.hpull, .vpull], .vpull),
        .shoulders: ([.vpush, .lateral], .lateral),
        .arms: ([.biceps, .triceps, .hpull, .hpush], .biceps),
        .legs: ([.squat, .lunge], .kneeExt),
        .glutes: ([.hinge, .squat, .lunge], .glute),
        .core: ([.squat, .hinge, .core], .core),
    ]

    private static func scheme(goal: TrainingGoal, xp: ExperienceLevel) -> (main: (Int, Int), acc: (Int, Int)) {
        let extra = xp == .advanced ? 1 : 0
        switch goal {
        case .strength:
            return (xp == .beginner ? (3, 5) : (5, 5), (3 + extra, 8))
        case .muscle:
            return ((xp == .beginner ? 3 : 4, 8), (3 + extra, 12))
        case .general:
            return ((3, 10), (2 + extra, 12))
        }
    }

    public static func programsFor(days: Int) -> [TrainingProgram] {
        programs.filter { $0.days[days] != nil }
    }

    public static func recommendedProgram(days: Int, experience: ExperienceLevel) -> TrainingProgram {
        let fits = programsFor(days: days)
        return fits.first(where: { $0.bestFor.contains(experience) }) ?? fits[0]
    }

    public static func buildPlan(_ input: PlanInput, library: [String: Exercise]) -> BuiltPlan {
        let days = min(6, max(2, input.days))
        let fits = programsFor(days: days)
        let program = fits.first(where: { $0.id == input.program }) ?? recommendedProgram(days: days, experience: input.experience)
        let templates = program.days[days] ?? []
        let allowed = input.gear.allowedEquipment
        let (mainScheme, accScheme) = scheme(goal: input.goal, xp: input.experience)

        var used: [PlanSlot: Int] = [:]
        func candidates(_ slot: PlanSlot) -> [String] {
            (slotExercises[slot] ?? []).filter { id in
                guard let ex = library[id] else { return false }
                return allowed.contains(ex.equipment)
            }
        }

        var planDays: [PlanDay] = []
        for (di, t) in templates.enumerated() {
            var slots = t.slots
            if let focus = input.focus, let rule = focusSlots[focus] {
                if slots.contains(where: { rule.trigger.contains($0.slot) }) {
                    slots.append(SlotRef(rule.extra, main: false))
                }
            }
            let budget = max(3, Int(floor(Double(input.minutes) / (minPerSet * 3.2))))
            while slots.count > budget {
                if let idx = slots.lastIndex(where: { !$0.main }) {
                    slots.remove(at: idx)
                } else {
                    break
                }
            }

            var items: [PlanItem] = []
            var dayIds = Set<String>()
            for (ii, s) in slots.enumerated() {
                let opts = candidates(s.slot)
                guard !opts.isEmpty else { continue }
                let key = "\(di)-\(ii)"
                let seen = used[s.slot] ?? 0
                var pick = (seen + (input.swaps[key] ?? 0)) % opts.count
                var tries = 0
                while dayIds.contains(opts[pick]) && tries < opts.count {
                    pick = (pick + 1) % opts.count
                    tries += 1
                }
                if dayIds.contains(opts[pick]) { continue }
                used[s.slot] = seen + 1
                dayIds.insert(opts[pick])
                let (sets, reps) = s.main ? mainScheme : accScheme
                items.append(PlanItem(key: key, slot: s.slot, main: s.main, exerciseId: opts[pick], sets: sets, reps: reps, alternatives: opts.count))
            }
            let mins = Int((Double(items.reduce(0) { $0 + $1.sets }) * minPerSet + 5.0).rounded())
            planDays.append(PlanDay(name: t.name, items: items, minutes: mins))
        }

        var weeklySets: [MuscleId: Double] = Dictionary(uniqueKeysWithValues: MuscleCatalog.orderedIds.map { ($0, 0.0) })
        for d in planDays {
            for it in d.items {
                guard let ex = library[it.exerciseId] else { continue }
                for m in ex.primary { weeklySets[m, default: 0] += Double(it.sets) }
                for m in ex.secondary { weeklySets[m, default: 0] += Double(it.sets) * 0.5 }
            }
        }
        return BuiltPlan(program: program, days: planDays, weeklySets: weeklySets)
    }

    public static func planToRoutines(_ plan: BuiltPlan, prefix: String = "") -> [Routine] {
        plan.days.enumerated().map { i, d in
            Routine(
                id: UnitFormat.uid(),
                name: prefix.isEmpty ? d.name : "\(prefix) · \(d.name)",
                color: routineColors[i % routineColors.count],
                icon: RoutineIconName.dumbbell.rawValue,
                exercises: d.items.map { RoutineExercise(exerciseId: $0.exerciseId, sets: $0.sets, reps: $0.reps) }
            )
        }
    }
}
