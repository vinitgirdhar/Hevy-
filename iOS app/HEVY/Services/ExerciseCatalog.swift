import Foundation
import UIKit

public struct ExerciseLibraryBundle: Codable, Sendable {
    public let exercises: [Exercise]
    public let stapleIds: [String]
    public let imageIds: [String]
    public let formCues: [String: [String]]
}

public final class ExerciseCatalog: Sendable {
    public static let shared = ExerciseCatalog()

    public let defaultExercises: [Exercise]
    public let stapleIds: Set<String>
    public let imageIds: Set<String>
    public let formCues: [String: [String]]

    private init() {
        let bundle = Bundle.main
        if let url = bundle.url(forResource: "exercise_library", withExtension: "json"),
           let data = try? Data(contentsOf: url),
           let decoded = try? JSONDecoder().decode(ExerciseLibraryBundle.self, from: data) {
            self.defaultExercises = decoded.exercises
            self.stapleIds = Set(decoded.stapleIds)
            self.imageIds = Set(decoded.imageIds)
            self.formCues = decoded.formCues
        } else {
            self.defaultExercises = []
            self.stapleIds = []
            self.imageIds = []
            self.formCues = [:]
        }
    }

    public func hasImage(for exerciseId: String) -> Bool {
        imageIds.contains(exerciseId)
    }

    public func cues(for exerciseId: String) -> [String] {
        formCues[exerciseId] ?? []
    }

    public func imageURL(for exerciseId: String, frame: Int) -> URL? {
        guard imageIds.contains(exerciseId) else { return nil }
        let filename = "\(exerciseId)-\(frame)"
        if let url = Bundle.main.url(forResource: filename, withExtension: "webp", subdirectory: "ex") {
            return url
        }
        return Bundle.main.url(forResource: filename, withExtension: "webp")
    }

    public func loadImage(for exerciseId: String, frame: Int) -> UIImage? {
        guard let url = imageURL(for: exerciseId, frame: frame),
              let data = try? Data(contentsOf: url) else { return nil }
        return UIImage(data: data)
    }
}

// MARK: - Seed & Demo Data

public enum SeedData {
    public static func starterRoutines() -> [Routine] {
        [
            Routine(id: UnitFormat.uid(), name: "Back bicep", color: .yellow, icon: RoutineIconName.dumbbell.rawValue, exercises: [
                RoutineExercise(exerciseId: "lat-pulldown", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "barbell-row", sets: 3, reps: 8),
                RoutineExercise(exerciseId: "seated-cable-row", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "face-pull", sets: 3, reps: 15),
                RoutineExercise(exerciseId: "barbell-curl", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "hammer-curl", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "incline-db-curl", sets: 3, reps: 12),
            ]),
            Routine(id: UnitFormat.uid(), name: "Lower 1", color: .green, icon: RoutineIconName.barbell.rawValue, exercises: [
                RoutineExercise(exerciseId: "squat", sets: 4, reps: 6),
                RoutineExercise(exerciseId: "romanian-deadlift", sets: 3, reps: 8),
                RoutineExercise(exerciseId: "leg-extension", sets: 3, reps: 12),
                RoutineExercise(exerciseId: "leg-curl", sets: 3, reps: 12),
                RoutineExercise(exerciseId: "standing-calf-raise", sets: 4, reps: 12),
            ]),
            Routine(id: UnitFormat.uid(), name: "Lower2", color: .red, icon: RoutineIconName.footprints.rawValue, exercises: [
                RoutineExercise(exerciseId: "leg-press", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "hip-thrust", sets: 3, reps: 8),
                RoutineExercise(exerciseId: "bulgarian-split-squat", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "seated-leg-curl", sets: 3, reps: 12),
                RoutineExercise(exerciseId: "seated-calf-raise", sets: 4, reps: 15),
            ]),
            Routine(id: UnitFormat.uid(), name: "Upper2", color: .blue, icon: RoutineIconName.flame.rawValue, exercises: [
                RoutineExercise(exerciseId: "incline-db-press", sets: 3, reps: 8),
                RoutineExercise(exerciseId: "machine-chest-press", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "db-shoulder-press", sets: 3, reps: 10),
                RoutineExercise(exerciseId: "lateral-raise", sets: 3, reps: 15),
                RoutineExercise(exerciseId: "cable-fly", sets: 3, reps: 12),
                RoutineExercise(exerciseId: "tricep-pushdown", sets: 3, reps: 12),
                RoutineExercise(exerciseId: "overhead-tricep-ext", sets: 3, reps: 12),
            ]),
        ]
    }

    public static func demoSessions(routines: [Routine], exercises: [String: Exercise], now: Double) -> [Session] {
        guard !routines.isEmpty else { return [] }
        let baseKg: [Equipment: Double] = [
            .barbell: 60, .dumbbell: 20, .machine: 55, .cable: 35, .bodyweight: 0, .kettlebell: 16, .other: 20,
        ]
        var seed: Int64 = 7
        func rand() -> Double {
            seed = (seed * 16807) % 2_147_483_647
            return Double(seed) / 2_147_483_647.0
        }
        let dayOffsets = [35, 33, 31, 29, 28, 26, 24, 22, 21, 19, 17, 15, 14, 12, 10, 8, 7, 5, 3, 1]
        let cal = Calendar.current
        var out: [Session] = []
        for (i, daysAgo) in dayOffsets.enumerated() {
            let r = routines[i % routines.count]
            let rawDate = Date(timeIntervalSince1970: (now - Double(daysAgo) * RecoveryEngine.dayMs) / 1000.0)
            var comps = cal.dateComponents([.year, .month, .day], from: rawDate)
            comps.hour = 17 + Int(floor(rand() * 3.0))
            comps.minute = Int(floor(rand() * 60.0))
            comps.second = 0
            let start = (cal.date(from: comps) ?? rawDate).timeIntervalSince1970 * 1000.0
            var t = start + 5 * 60_000.0
            let progress = 1.0 + Double(20 - i) * -0.006 + 0.12
            var sessExercises: [SessionExercise] = []
            for re in r.exercises {
                let eq = exercises[re.exerciseId]?.equipment ?? .other
                let base = (baseKg[eq] ?? 20) * progress
                var sets: [SetEntry] = []
                for _ in 0..<re.sets {
                    t += (90.0 + rand() * 80.0) * 1000.0
                    let weight = base > 0 ? ((base * (0.95 + rand() * 0.1)) / 2.5).rounded() * 2.5 : 0
                    let reps = max(5, re.reps + Int((rand() * 2.0 - 1.0).rounded()))
                    sets.append(SetEntry(id: UnitFormat.uid(), weight: weight, reps: reps, done: true, completedAt: t))
                }
                t += 60_000.0
                sessExercises.append(SessionExercise(id: UnitFormat.uid(), exerciseId: re.exerciseId, sets: sets))
            }
            out.append(Session(
                id: UnitFormat.uid(),
                name: r.name,
                routineId: r.id,
                startedAt: start,
                endedAt: t + 180_000.0,
                exercises: sessExercises
            ))
        }
        return out
    }
}
