import Foundation
import Testing
@testable import HEVY

struct HEVYBrainTests {
    private let bench = Exercise(id: "bench-press", name: "Bench Press", primary: [.chest], secondary: [.triceps, .deltoids], equipment: .barbell)
    private let pullUp = Exercise(id: "pull-up", name: "Pull-Up", primary: [.upperBack], secondary: [.biceps], equipment: .bodyweight)
    private let latRaise = Exercise(id: "lateral-raise", name: "Lateral Raise", primary: [.deltoids], secondary: [], equipment: .dumbbell, toFailure: true)

    @Test("inferSecondary matches exact web rules")
    func testInferSecondary() {
        #expect(MuscleCatalog.inferSecondary(primary: [.chest]) == [.triceps, .deltoids])
        #expect(MuscleCatalog.inferSecondary(primary: [.chest, .triceps]) == [.deltoids])
        #expect(MuscleCatalog.inferSecondary(primary: [.hamstring, .gluteal]).isEmpty)
        #expect(MuscleCatalog.inferSecondary(primary: []).isEmpty)
    }

    @Test("Bodyweight shares and stamping")
    func testBodyweight() {
        #expect(BodyweightMath.bodyweightShare(name: "Pull Up", equipment: .bodyweight) == 1.0)
        #expect(BodyweightMath.bodyweightShare(name: "Chin-Up", equipment: .bodyweight) == 1.0)
        #expect(BodyweightMath.bodyweightShare(name: "Dips", equipment: .bodyweight) == 0.95)
        #expect(BodyweightMath.bodyweightShare(name: "Push Up", equipment: .bodyweight) == 0.64)
        #expect(BodyweightMath.bodyweightShare(name: "Incline Push Up", equipment: .bodyweight) == 0.5)
        #expect(BodyweightMath.bodyweightShare(name: "Decline Push Up", equipment: .bodyweight) == 0.7)
        #expect(BodyweightMath.bodyweightShare(name: "Hanging Leg Raise", equipment: .bodyweight) == 0.3)
        #expect(BodyweightMath.bodyweightShare(name: "Plank", equipment: .bodyweight) == 0.0)
        #expect(BodyweightMath.bodyweightShare(name: "Pull Up", equipment: .machine) == 0.0)

        let sess = Session(
            id: "s1",
            name: "Pull",
            startedAt: 1000,
            endedAt: 2000,
            exercises: [SessionExercise(id: "e1", exerciseId: "pull-up", sets: [SetEntry(id: "st1", weight: 10, reps: 8, done: true)])]
        )
        let exMap = ["pull-up": pullUp]
        let stamped = BodyweightMath.stampBodyweight(sess, exercises: exMap, bodyKg: 80)
        #expect(stamped.exercises[0].sets[0].bw == 80)
        // Re-stamping with 90kg preserves original 80kg
        let restamped = BodyweightMath.stampBodyweight(stamped, exercises: exMap, bodyKg: 90)
        #expect(restamped.exercises[0].sets[0].bw == 80)
        #expect(BodyweightMath.load(restamped.exercises[0].sets[0]) == 90)
    }

    @Test("Epley e1RM and effort factors")
    func testE1RMAndEffort() {
        #expect(RecoveryEngine.e1rm(weight: 100, reps: 1) == 100)
        #expect(abs(RecoveryEngine.e1rm(weight: 100, reps: 15) - 150) < 0.001)
        #expect(abs(RecoveryEngine.e1rm(weight: 100, reps: 25) - 150) < 0.001) // capped at 15

        let eff5 = SetEntry(id: "1", weight: 10, reps: 0, done: true, effort: 5)
        #expect(RecoveryEngine.setEffort(eff5, bestE1RM: 0) == 1.1)
        let eff1 = SetEntry(id: "2", weight: 10, reps: 0, done: true, effort: 1)
        #expect(RecoveryEngine.setEffort(eff1, bestE1RM: 0) == 0.6)
        let empty = SetEntry(id: "3", weight: 10, reps: 0, done: true)
        #expect(RecoveryEngine.setEffort(empty, bestE1RM: 0) == 0)
    }

    @Test("Recovery decay curve & freshness states")
    func testRecoveryDecay() {
        let t0 = 1_700_000_000_000.0
        let sets = (0..<10).map { i in SetEntry(id: "s\(i)", weight: 100, reps: 5, done: true, completedAt: t0) }
        let sess = Session(id: "sess1", name: "Push", startedAt: t0, endedAt: t0 + 300_000, exercises: [SessionExercise(id: "ex1", exerciseId: "bench-press", sets: sets)])
        let exMap = ["bench-press": bench]

        let after30m = RecoveryEngine.analyzeMuscles(sessions: [sess], exercises: exMap, at: t0 + 0.5 * RecoveryEngine.hourMs)
        let chestNow = after30m.first(where: { $0.id == .chest })!
        let triNow = after30m.first(where: { $0.id == .triceps })!
        #expect(chestNow.state == .depleted)
        #expect(chestNow.readyInH > 24)
        #expect(triNow.pct > chestNow.pct)

        let after30h = RecoveryEngine.analyzeMuscles(sessions: [sess], exercises: exMap, at: t0 + 30 * RecoveryEngine.hourMs)
        #expect(after30h.first(where: { $0.id == .chest })!.state == .fatigued)

        let after72h = RecoveryEngine.analyzeMuscles(sessions: [sess], exercises: exMap, at: t0 + 72 * RecoveryEngine.hourMs)
        #expect(after72h.first(where: { $0.id == .chest })!.state == .recovered)
    }

    @Test("Double progression suggestions (reps, weight, plateau, reset)")
    func testDoubleProgression() {
        func mk(_ w: Double, _ reps: Int...) -> [PlannedSet] { reps.map { PlannedSet(weight: w, reps: $0) } }

        #expect(ProgressionEngine.suggest(history: [mk(40, 10, 9, 8)], equipment: .machine) == nil)

        let addRep = ProgressionEngine.suggest(history: [mk(40, 10, 9, 8), mk(40, 9, 9, 8)], equipment: .machine)!
        #expect(addRep.kind == .reps)
        #expect(addRep.sets.map(\.reps) == [11, 10, 9])

        let addWeight = ProgressionEngine.suggest(history: [mk(40, 12, 12, 12), mk(40, 11, 11, 10)], equipment: .machine)!
        #expect(addWeight.kind == .weight)
        #expect(addWeight.sets[0].weight == 42.5)
        #expect(addWeight.sets[0].reps == 8)

        let reset = ProgressionEngine.suggest(history: [mk(100, 5, 4), mk(100, 6, 5), mk(100, 7, 6)], equipment: .barbell)!
        #expect(reset.kind == .reset)
        #expect(reset.sets[0].weight == 90)
        #expect(reset.sets[0].reps == 6)

        #expect(ProgressionEngine.microStep(weight: 20) == 0.5)
        #expect(ProgressionEngine.microStep(weight: 60) == 1.5)
        #expect(ProgressionEngine.microStep(weight: 140) == 2.5)
    }

    @Test("Guess exercise & fuzzy search")
    func testGuessAndSearch() {
        let lib = ExerciseCatalog.shared.defaultExercises
        #expect(lib.count == 515)

        let g1 = GuessExerciseEngine.guessExercise(name: "dumbbell leg curl thing", library: lib)
        #expect(g1.primary.contains(.hamstring))
        #expect(!g1.primary.contains(.biceps))
        #expect(g1.equipment == .dumbbell)

        let rdlHits = SearchEngine.searchExercises(query: "rdl", in: lib)
        #expect(!rdlHits.isEmpty)
        #expect(rdlHits[0].name.lowercased().contains("romanian"))
    }

    @Test("Recovery code format & CSV / AI plan parsers")
    func testCodesAndParsers() throws {
        let code = RecoveryCodeService.newRecoveryCode()
        #expect(code.count == 16)
        let formatted = RecoveryCodeService.formatCode(code)
        #expect(formatted.count == 19)
        #expect(RecoveryCodeService.normalizeCode(formatted) == code)

        let aiReply = """
        Here is your split!
        ```hevy-plan
        {
          "name": "PPL Pro",
          "days": [
            { "name": "Push", "exercises": [{ "name": "Bench Press", "sets": 4, "reps": "8-10" }] }
          ]
        }
        ```
        """
        let plan = try PlanImportService.extractPlan(from: aiReply)
        #expect(plan.name == "PPL Pro")
        #expect(plan.days.count == 1)
        #expect(plan.days[0].exercises[0].reps == 10)

        let csv = """
        title,start_time,exercise_title,set_type,weight_kg,reps
        Push,2026-11-20 18:00:00,Bench Press (Barbell),normal,80,8
        Push,2026-11-20 18:00:00,Bench Press (Barbell),normal,80,8
        """
        let parsed = try WorkoutImporter.readExport(csv)
        #expect(parsed.source == .hevy)
        #expect(parsed.unit == .kg)
        #expect(parsed.workouts.count == 1)
        #expect(parsed.workouts[0].exercises[0].sets.count == 2)
    }
}
