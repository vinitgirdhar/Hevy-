import Foundation

// MARK: - Muscle & Equipment

public enum MuscleId: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case chest = "chest"
    case deltoids = "deltoids"
    case triceps = "triceps"
    case upperBack = "upper-back"
    case trapezius = "trapezius"
    case biceps = "biceps"
    case forearm = "forearm"
    case lowerBack = "lower-back"
    case quadriceps = "quadriceps"
    case hamstring = "hamstring"
    case gluteal = "gluteal"
    case adductors = "adductors"
    case calves = "calves"
    case abs = "abs"
    case obliques = "obliques"

    public var id: String { rawValue }
}

public enum Equipment: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case barbell
    case dumbbell
    case machine
    case cable
    case bodyweight
    case kettlebell
    case other

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .barbell: "Barbell"
        case .dumbbell: "Dumbbell"
        case .machine: "Machine"
        case .cable: "Cable"
        case .bodyweight: "Bodyweight"
        case .kettlebell: "Kettlebell"
        case .other: "Other"
        }
    }
}

// MARK: - Exercise

public struct Exercise: Codable, Identifiable, Hashable, Sendable {
    public var id: String
    public var name: String
    public var primary: [MuscleId]
    public var secondary: [MuscleId]
    public var equipment: Equipment
    public var custom: Bool?
    public var toFailure: Bool?

    public init(
        id: String,
        name: String,
        primary: [MuscleId],
        secondary: [MuscleId] = [],
        equipment: Equipment,
        custom: Bool? = nil,
        toFailure: Bool? = nil
    ) {
        self.id = id
        self.name = name
        self.primary = primary
        self.secondary = secondary
        self.equipment = equipment
        self.custom = custom
        self.toFailure = toFailure
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        primary = try c.decodeIfPresent([MuscleId].self, forKey: .primary) ?? []
        secondary = try c.decodeIfPresent([MuscleId].self, forKey: .secondary) ?? []
        equipment = try c.decodeIfPresent(Equipment.self, forKey: .equipment) ?? .other
        custom = try c.decodeIfPresent(Bool.self, forKey: .custom)
        toFailure = try c.decodeIfPresent(Bool.self, forKey: .toFailure)
    }

    public var isCustom: Bool { custom == true }
    public var isToFailure: Bool { toFailure == true }
}

// MARK: - Sets & Sessions

public enum SetTag: String, Codable, Hashable, Sendable {
    case drop
    case failure
}

public struct SetEntry: Codable, Identifiable, Hashable, Sendable {
    public var id: String
    public var weight: Double
    public var reps: Int
    public var done: Bool
    public var completedAt: Double?
    public var warmup: Bool?
    public var tag: SetTag?
    public var note: String?
    public var effort: Int? // 1...5
    public var bw: Double?
    public var pairedWith: String?

    public init(
        id: String,
        weight: Double,
        reps: Int,
        done: Bool,
        completedAt: Double? = nil,
        warmup: Bool? = nil,
        tag: SetTag? = nil,
        note: String? = nil,
        effort: Int? = nil,
        bw: Double? = nil,
        pairedWith: String? = nil
    ) {
        self.id = id
        self.weight = weight
        self.reps = reps
        self.done = done
        self.completedAt = completedAt
        self.warmup = warmup
        self.tag = tag
        self.note = note
        self.effort = effort
        self.bw = bw
        self.pairedWith = pairedWith
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        weight = try c.decodeIfPresent(Double.self, forKey: .weight) ?? 0
        if let intReps = try? c.decode(Int.self, forKey: .reps) {
            reps = intReps
        } else if let dblReps = try? c.decode(Double.self, forKey: .reps) {
            reps = Int(dblReps.rounded())
        } else {
            reps = 0
        }
        done = try c.decodeIfPresent(Bool.self, forKey: .done) ?? false
        completedAt = try c.decodeIfPresent(Double.self, forKey: .completedAt)
        warmup = try c.decodeIfPresent(Bool.self, forKey: .warmup)
        tag = try c.decodeIfPresent(SetTag.self, forKey: .tag)
        note = try c.decodeIfPresent(String.self, forKey: .note)
        effort = try c.decodeIfPresent(Int.self, forKey: .effort)
        bw = try c.decodeIfPresent(Double.self, forKey: .bw)
        pairedWith = try c.decodeIfPresent(String.self, forKey: .pairedWith)
    }

    public var isWarmup: Bool { warmup == true }
}

public struct SessionExercise: Codable, Identifiable, Hashable, Sendable {
    public var id: String
    public var exerciseId: String
    public var sets: [SetEntry]
    public var supersetWith: String?
    public var supersetOf: String?

    public init(
        id: String,
        exerciseId: String,
        sets: [SetEntry],
        supersetWith: String? = nil,
        supersetOf: String? = nil
    ) {
        self.id = id
        self.exerciseId = exerciseId
        self.sets = sets
        self.supersetWith = supersetWith
        self.supersetOf = supersetOf
    }
}

public struct Session: Codable, Identifiable, Hashable, Sendable {
    public var id: String
    public var name: String
    public var routineId: String?
    public var startedAt: Double
    public var endedAt: Double?
    public var exercises: [SessionExercise]
    public var restEnd: Double?
    public var rating: Int? // 1...6

    public init(
        id: String,
        name: String,
        routineId: String? = nil,
        startedAt: Double,
        endedAt: Double? = nil,
        exercises: [SessionExercise],
        restEnd: Double? = nil,
        rating: Int? = nil
    ) {
        self.id = id
        self.name = name
        self.routineId = routineId
        self.startedAt = startedAt
        self.endedAt = endedAt
        self.exercises = exercises
        self.restEnd = restEnd
        self.rating = rating
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? "Workout"
        routineId = try c.decodeIfPresent(String.self, forKey: .routineId)
        startedAt = try c.decode(Double.self, forKey: .startedAt)
        endedAt = try c.decodeIfPresent(Double.self, forKey: .endedAt)
        exercises = try c.decodeIfPresent([SessionExercise].self, forKey: .exercises) ?? []
        restEnd = try c.decodeIfPresent(Double.self, forKey: .restEnd)
        rating = try c.decodeIfPresent(Int.self, forKey: .rating)
    }
}

// MARK: - Routines

public struct RoutineExercise: Codable, Hashable, Sendable, Identifiable {
    public var id: String { exerciseId }
    public var exerciseId: String
    public var sets: Int
    public var reps: Int

    public init(exerciseId: String, sets: Int, reps: Int) {
        self.exerciseId = exerciseId
        self.sets = sets
        self.reps = reps
    }

    enum CodingKeys: String, CodingKey {
        case exerciseId, sets, reps
    }
}

public struct Routine: Codable, Identifiable, Hashable, Sendable {
    public var id: String
    public var name: String
    public var color: RoutineColor
    public var icon: String?
    public var exercises: [RoutineExercise]

    public init(
        id: String,
        name: String,
        color: RoutineColor,
        icon: String? = nil,
        exercises: [RoutineExercise]
    ) {
        self.id = id
        self.name = name
        self.color = color
        self.icon = icon
        self.exercises = exercises
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        color = try c.decodeIfPresent(RoutineColor.self, forKey: .color) ?? .yellow
        icon = try c.decodeIfPresent(String.self, forKey: .icon)
        exercises = try c.decodeIfPresent([RoutineExercise].self, forKey: .exercises) ?? []
    }
}

// MARK: - Profile & AppData

public enum WeightUnit: String, Codable, CaseIterable, Hashable, Sendable {
    case kg
    case lb
}

public enum HeightUnit: String, Codable, CaseIterable, Hashable, Sendable {
    case cm
    case ft
}

public enum BodyModel: String, Codable, CaseIterable, Hashable, Sendable {
    case male
    case female
}

public enum TrainingGoal: String, Codable, CaseIterable, Hashable, Sendable {
    case muscle
    case strength
    case general
}

public enum ExperienceLevel: String, Codable, CaseIterable, Hashable, Sendable {
    case beginner
    case intermediate
    case advanced
}

public struct Profile: Codable, Hashable, Sendable {
    public var name: String
    public var avatar: String?
    public var weeklyGoal: Int
    public var theme: ThemeMode
    public var accent: AccentPreset
    public var restSeconds: Int
    public var weightUnit: WeightUnit?
    public var heightUnit: HeightUnit?
    public var finish: FinishMode?
    public var backdrop: String?
    public var recoveryCode: String?
    public var idleSeconds: Int?
    public var bodyModel: BodyModel
    public var accentHex: String?
    public var onboarded: Bool?
    public var age: Int?
    public var heightCm: Double?
    public var weightKg: Double?
    public var goal: TrainingGoal?
    public var experience: ExperienceLevel?

    public init(
        name: String = "Athlete",
        avatar: String? = nil,
        weeklyGoal: Int = 4,
        theme: ThemeMode = .dark,
        accent: AccentPreset = .yellow,
        restSeconds: Int = 90,
        weightUnit: WeightUnit? = nil,
        heightUnit: HeightUnit? = nil,
        finish: FinishMode? = nil,
        backdrop: String? = nil,
        recoveryCode: String? = nil,
        idleSeconds: Int? = nil,
        bodyModel: BodyModel = .male,
        accentHex: String? = nil,
        onboarded: Bool? = nil,
        age: Int? = nil,
        heightCm: Double? = nil,
        weightKg: Double? = nil,
        goal: TrainingGoal? = nil,
        experience: ExperienceLevel? = nil
    ) {
        self.name = name
        self.avatar = avatar
        self.weeklyGoal = weeklyGoal
        self.theme = theme
        self.accent = accent
        self.restSeconds = restSeconds
        self.weightUnit = weightUnit
        self.heightUnit = heightUnit
        self.finish = finish
        self.backdrop = backdrop
        self.recoveryCode = recoveryCode
        self.idleSeconds = idleSeconds
        self.bodyModel = bodyModel
        self.accentHex = accentHex
        self.onboarded = onboarded
        self.age = age
        self.heightCm = heightCm
        self.weightKg = weightKg
        self.goal = goal
        self.experience = experience
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? "Athlete"
        avatar = try c.decodeIfPresent(String.self, forKey: .avatar)
        weeklyGoal = try c.decodeIfPresent(Int.self, forKey: .weeklyGoal) ?? 4
        theme = try c.decodeIfPresent(ThemeMode.self, forKey: .theme) ?? .dark
        accent = try c.decodeIfPresent(AccentPreset.self, forKey: .accent) ?? .yellow
        restSeconds = try c.decodeIfPresent(Int.self, forKey: .restSeconds) ?? 90
        weightUnit = try c.decodeIfPresent(WeightUnit.self, forKey: .weightUnit)
        heightUnit = try c.decodeIfPresent(HeightUnit.self, forKey: .heightUnit)
        finish = try c.decodeIfPresent(FinishMode.self, forKey: .finish)
        backdrop = try c.decodeIfPresent(String.self, forKey: .backdrop)
        recoveryCode = try c.decodeIfPresent(String.self, forKey: .recoveryCode)
        idleSeconds = try c.decodeIfPresent(Int.self, forKey: .idleSeconds)
        bodyModel = try c.decodeIfPresent(BodyModel.self, forKey: .bodyModel) ?? .male
        accentHex = try c.decodeIfPresent(String.self, forKey: .accentHex)
        onboarded = try c.decodeIfPresent(Bool.self, forKey: .onboarded)
        age = try c.decodeIfPresent(Int.self, forKey: .age)
        heightCm = try c.decodeIfPresent(Double.self, forKey: .heightCm)
        weightKg = try c.decodeIfPresent(Double.self, forKey: .weightKg)
        goal = try c.decodeIfPresent(TrainingGoal.self, forKey: .goal)
        experience = try c.decodeIfPresent(ExperienceLevel.self, forKey: .experience)
    }

    public var resolvedWeightUnit: WeightUnit { weightUnit ?? .kg }
    public var resolvedHeightUnit: HeightUnit { heightUnit ?? .cm }
    public var resolvedFinish: FinishMode { finish ?? .vivid }
    public var resolvedIdleSeconds: Int { idleSeconds ?? 15 }
    public var isOnboarded: Bool { onboarded == true }
}

public struct AppData: Codable, Hashable, Sendable {
    public var profile: Profile
    public var exercises: [Exercise]
    public var routines: [Routine]
    public var sessions: [Session]

    public init(profile: Profile, exercises: [Exercise], routines: [Routine], sessions: [Session]) {
        self.profile = profile
        self.exercises = exercises
        self.routines = routines
        self.sessions = sessions
    }
}

public struct PersistedStoreState: Codable, Sendable {
    public var profile: Profile
    public var exercises: [Exercise]
    public var routines: [Routine]
    public var sessions: [Session]
    public var active: Session?

    public init(profile: Profile, exercises: [Exercise], routines: [Routine], sessions: [Session], active: Session? = nil) {
        self.profile = profile
        self.exercises = exercises
        self.routines = routines
        self.sessions = sessions
        self.active = active
    }
}

// MARK: - Workout Ratings (1...6)

public struct WorkoutRatingMeta: Sendable {
    public let level: Int
    public let name: String
    public let line: String
    public let heat: Int // 0...3
}

public enum WorkoutRatings {
    public static let all: [WorkoutRatingMeta] = [
        WorkoutRatingMeta(level: 1, name: "Easy", line: "Light work — plenty left in the tank.", heat: 0),
        WorkoutRatingMeta(level: 2, name: "Steady", line: "Controlled session, right on pace.", heat: 0),
        WorkoutRatingMeta(level: 3, name: "Solid", line: "Good honest training. Box ticked.", heat: 0),
        WorkoutRatingMeta(level: 4, name: "Hard", line: "Pushed close to the edge today.", heat: 1),
        WorkoutRatingMeta(level: 5, name: "All-out", line: "Left nothing behind on the floor.", heat: 2),
        WorkoutRatingMeta(level: 6, name: "Gandfaad", line: "Absolute carnage. Beyond your best.", heat: 3),
    ]

    public static func meta(for level: Int) -> WorkoutRatingMeta {
        all.first(where: { $0.level == level }) ?? all[2]
    }
}
