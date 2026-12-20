import Foundation
import Testing
@testable import HEVY

@MainActor
struct QuickLogTests {
    private func makeStore(sets: [SetEntry], toFailure: Bool = false) -> (AppStore, String) {
        let store = AppStore(persistence: PersistenceActor(filename: "quicklog-test-\(UUID().uuidString).json"))
        let ex = store.exercises.first { $0.isToFailure == toFailure }!
        store.updateProfile { $0.restSeconds = 90 }
        store.active = Session(
            id: "s1", name: "Push", startedAt: UnitFormat.nowMs(),
            exercises: [SessionExercise(id: "e1", exerciseId: ex.id, sets: sets)]
        )
        return (store, ex.name)
    }

    @Test("Quick log completes the first open set and starts rest")
    func logsNextSet() {
        let (store, name) = makeStore(sets: [
            SetEntry(id: "a", weight: 60, reps: 8, done: false),
            SetEntry(id: "b", weight: 60, reps: 8, done: false),
        ])
        #expect(store.nextPendingSet()?.exerciseName == name)
        #expect(store.nextPendingSet()?.setNumber == 1)

        let result = store.quickLogNextSet()
        guard case .logged(let set) = result else {
            Issue.record("expected .logged, got \(result)")
            return
        }
        #expect(set.setId == "a")
        #expect(store.active?.exercises[0].sets[0].done == true)
        #expect(store.active?.exercises[0].sets[1].done == false)
        #expect((store.active?.restEnd ?? 0) > UnitFormat.nowMs())
        #expect(store.nextPendingSet()?.setNumber == 2)
    }

    @Test("Typed reps override the planned reps")
    func logsWithReps() {
        let (store, _) = makeStore(sets: [SetEntry(id: "a", weight: 60, reps: 8, done: false)])
        _ = store.quickLogNextSet(reps: 11)
        #expect(store.active?.exercises[0].sets[0].reps == 11)
        #expect(store.quickLogNextSet() == .allDone)
    }

    @Test("Sets without reps need the app")
    func needsAppWithoutReps() {
        let (store, _) = makeStore(sets: [SetEntry(id: "a", weight: 60, reps: 0, done: false)])
        #expect(store.quickLogNextSet() == .needsApp)
        #expect(store.active?.exercises[0].sets[0].done == false)
    }

    @Test("Adjusting rest past now clears it")
    func adjustRestClears() {
        let (store, _) = makeStore(sets: [SetEntry(id: "a", weight: 60, reps: 8, done: false)])
        store.active?.restEnd = UnitFormat.nowMs() + 10_000
        store.adjustRest(seconds: 30)
        #expect((store.active?.restEnd ?? 0) > UnitFormat.nowMs() + 30_000)
        store.adjustRest(seconds: -120)
        #expect(store.active?.restEnd == nil)
    }

    @Test("Superset sets are logged in logger order: a1, b1, a2, b2")
    func supersetOrder() {
        let (store, _) = makeStore(sets: [
            SetEntry(id: "a1", weight: 60, reps: 8, done: false),
            SetEntry(id: "a2", weight: 60, reps: 8, done: false),
        ])
        let partner = store.exercises.first { !$0.isToFailure && $0.id != store.active?.exercises[0].exerciseId }!
        store.active?.exercises.append(SessionExercise(id: "e2", exerciseId: partner.id, sets: [
            SetEntry(id: "b1", weight: 20, reps: 10, done: false, pairedWith: "a1"),
            SetEntry(id: "b2", weight: 20, reps: 10, done: false, pairedWith: "a2"),
        ], supersetOf: "e1"))
        store.active?.exercises[0].supersetWith = "e2"

        var order: [String] = []
        while case .logged(let set) = store.quickLogNextSet() { order.append(set.setId) }
        #expect(order == ["a1", "b1", "a2", "b2"])
        #expect(store.active?.restEnd != nil) // rest only after the pair finished
    }
}
