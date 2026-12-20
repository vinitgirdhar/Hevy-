import Foundation

public struct SetPatch: Sendable {
    public var weight: Double?
    public var reps: Int?
    public var note: String??
    public var warmup: Bool??
    public var tag: SetTag??
    public var completedAt: Double??
    public var effort: Int??

    public init(
        weight: Double? = nil,
        reps: Int? = nil,
        note: String?? = nil,
        warmup: Bool?? = nil,
        tag: SetTag?? = nil,
        completedAt: Double?? = nil,
        effort: Int?? = nil
    ) {
        self.weight = weight
        self.reps = reps
        self.note = note
        self.warmup = warmup
        self.tag = tag
        self.completedAt = completedAt
        self.effort = effort
    }

    public func applying(to set: SetEntry) -> SetEntry {
        var copy = set
        if let weight { copy.weight = weight }
        if let reps { copy.reps = reps }
        if let note { copy.note = note }
        if let warmup { copy.warmup = warmup }
        if let tag { copy.tag = tag }
        if let completedAt { copy.completedAt = completedAt }
        if let effort { copy.effort = effort }
        return copy
    }
}

public struct PairedSetRef: Sendable {
    public let exercise: SessionExercise
    public let set: SetEntry
    public let index: Int
}

public enum SetOperations {
    private static func refit(_ sess: Session, exercises: [SessionExercise]) -> Session {
        var times: [Double] = []
        for e in exercises {
            for st in e.sets {
                times.append(st.completedAt ?? sess.startedAt)
            }
        }
        var copy = sess
        copy.exercises = exercises
        if let minT = times.min(), let maxT = times.max() {
            copy.startedAt = min(sess.startedAt, minT)
            if let end = sess.endedAt {
                copy.endedAt = max(end, maxT)
            }
        }
        return copy
    }

    public static func editSessionSet(
        _ sess: Session,
        setId: String,
        patch: SetPatch,
        exerciseId: String? = nil,
        dropEmpty: Bool
    ) -> Session {
        var moved: SetEntry?
        var sourceExerciseId: String?
        var nextExercises: [SessionExercise] = []

        for var ex in sess.exercises {
            if let idx = ex.sets.firstIndex(where: { $0.id == setId }) {
                let updated = patch.applying(to: ex.sets[idx])
                if let targetExId = exerciseId, targetExId != ex.exerciseId {
                    moved = updated
                    sourceExerciseId = ex.exerciseId
                    ex.sets.remove(at: idx)
                } else {
                    ex.sets[idx] = updated
                }
            }
            nextExercises.append(ex)
        }

        if let moved, let targetExId = exerciseId, targetExId != sourceExerciseId {
            if let targetIdx = nextExercises.firstIndex(where: { $0.exerciseId == targetExId }) {
                nextExercises[targetIdx].sets.append(moved)
            } else {
                nextExercises.append(SessionExercise(id: UnitFormat.uid(), exerciseId: targetExId, sets: [moved]))
            }
        }

        if dropEmpty {
            nextExercises.removeAll { $0.sets.isEmpty }
        }
        return refit(sess, exercises: nextExercises)
    }

    public static func removeSessionSet(_ sess: Session, setId: String, dropEmpty: Bool) -> Session {
        var copy = sess
        copy.exercises = copy.exercises.map { ex in
            var e = ex
            e.sets.removeAll { $0.id == setId }
            return e
        }
        if dropEmpty {
            copy.exercises.removeAll { $0.sets.isEmpty }
        }
        return copy
    }

    // MARK: - Drop sets & Supersets

    public static func dropWeight(kg: Double, stepKg: Double) -> Double {
        guard kg > 0, stepKg > 0 else { return 0 }
        return max(stepKg, ((kg * 0.8) / stepKg).rounded() * stepKg)
    }

    public static func addDropSet(_ s: Session, exId: String, afterSetId: String, stepKg: Double) -> Session {
        var copy = s
        guard let ei = copy.exercises.firstIndex(where: { $0.id == exId }),
              let i = copy.exercises[ei].sets.firstIndex(where: { $0.id == afterSetId }) else { return s }
        var j = i + 1
        while j < copy.exercises[ei].sets.count && copy.exercises[ei].sets[j].tag == .drop {
            j += 1
        }
        let from = copy.exercises[ei].sets[j - 1]
        let drop = SetEntry(
            id: UnitFormat.uid(),
            weight: dropWeight(kg: from.weight, stepKg: stepKg),
            reps: from.reps,
            done: false,
            tag: .drop
        )
        copy.exercises[ei].sets.insert(drop, at: j)
        return copy
    }

    public static func addSupersetSet(
        _ s: Session,
        exId: String,
        afterSetId: String,
        partnerExerciseId: String,
        guess: (weight: Double, reps: Int)? = nil
    ) -> Session {
        var copy = s
        guard let ownerIdx = copy.exercises.firstIndex(where: { $0.id == exId }) else { return s }
        let owner = copy.exercises[ownerIdx]
        guard partnerExerciseId != owner.exerciseId else { return s }

        let existingPartnerIdx = copy.exercises.firstIndex(where: { $0.exerciseId == partnerExerciseId })
        let lastPaired = existingPartnerIdx.flatMap { copy.exercises[$0].sets.last(where: { $0.pairedWith != nil }) }
        let newSet = SetEntry(
            id: UnitFormat.uid(),
            weight: lastPaired?.weight ?? guess?.weight ?? 0,
            reps: lastPaired?.reps ?? guess?.reps ?? 10,
            done: false,
            pairedWith: afterSetId
        )

        copy.exercises[ownerIdx].supersetWith = partnerExerciseId
        if let pIdx = existingPartnerIdx {
            copy.exercises[pIdx].sets.append(newSet)
        } else {
            let partnerCard = SessionExercise(
                id: UnitFormat.uid(),
                exerciseId: partnerExerciseId,
                sets: [newSet],
                supersetOf: exId
            )
            copy.exercises.insert(partnerCard, at: ownerIdx + 1)
        }
        return copy
    }

    public static func pairedSets(in s: Session, setId: String) -> [PairedSetRef] {
        var out: [PairedSetRef] = []
        for ex in s.exercises {
            for (i, st) in ex.sets.enumerated() where st.pairedWith == setId {
                out.append(PairedSetRef(exercise: ex, set: st, index: i))
            }
        }
        return out
    }

    public static func hasFollowUp(in s: Session, exercise ex: SessionExercise, index i: Int) -> Bool {
        if i + 1 < ex.sets.count && ex.sets[i + 1].tag == .drop && !ex.sets[i + 1].done {
            return true
        }
        guard i < ex.sets.count else { return false }
        return pairedSets(in: s, setId: ex.sets[i].id).contains { !$0.set.done }
    }

    public static func ownSets(_ ex: SessionExercise) -> [(set: SetEntry, index: Int)] {
        ex.sets.enumerated().compactMap { i, st in
            st.pairedWith == nil ? (st, i) : nil
        }
    }

    public static func editSetCatchUp(
        sets: [SetEntry],
        setId: String,
        patch: (inout SetEntry) -> Void,
        filled: (SetEntry) -> Bool,
        now: Double
    ) -> [SetEntry] {
        guard let idx = sets.firstIndex(where: { $0.id == setId }) else { return sets }
        let catchUp = !sets[idx].done && sets[idx].pairedWith == nil
        var out = sets
        patch(&out[idx])
        if catchUp {
            for j in 0..<idx {
                if !out[j].done && out[j].pairedWith == nil && filled(out[j]) {
                    out[j].done = true
                    out[j].completedAt = now
                }
            }
        }
        return out
    }
}
