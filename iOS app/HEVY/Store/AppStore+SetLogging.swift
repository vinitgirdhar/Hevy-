import Foundation

/// The next unfinished set of the active workout, as shown on notifications and the Live Activity.
public struct PendingSet: Sendable, Equatable {
    public let exerciseEntryId: String
    public let setId: String
    public let exerciseName: String
    public let setNumber: Int
    public let setCount: Int
    public let weightKg: Double
    public let reps: Int
    public let isToFailure: Bool

    /// e.g. "60 kg × 8"; nil when the set has no reps planned yet.
    public func plan(unit: WeightUnit) -> String? {
        guard reps > 0 else { return nil }
        return UnitFormat.fmtSet(weight: weightKg, reps: reps, effort: nil, unit: unit)
    }
}

public enum QuickLogResult: Equatable {
    case logged(PendingSet)
    case needsApp      // to-failure set (needs an effort rating) or no reps to log
    case noWorkout
    case allDone
}

/// Set completion shared by the logger, notification actions and Live Activity buttons,
/// so all three start rest and reschedule the rest notification the same way.
public extension AppStore {
    /// Same order as the logger: each own set, then its superset partner sets, then the next own set.
    func nextPendingSet() -> PendingSet? {
        guard let active else { return nil }
        for ex in active.exercises where ex.supersetOf == nil {
            for (set, i) in SetOperations.ownSets(ex) {
                if !set.done { return pending(ex, set, i) }
                if let p = SetOperations.pairedSets(in: active, setId: set.id).first(where: { !$0.set.done }) {
                    return pending(p.exercise, p.set, p.index)
                }
            }
        }
        // Anything left over (e.g. a partner card whose owner was removed), in list order.
        for ex in active.exercises {
            if let i = ex.sets.firstIndex(where: { !$0.done }) { return pending(ex, ex.sets[i], i) }
        }
        return nil
    }

    private func pending(_ ex: SessionExercise, _ set: SetEntry, _ i: Int) -> PendingSet {
        let model = exerciseMap[ex.exerciseId]
        return PendingSet(
            exerciseEntryId: ex.id,
            setId: set.id,
            exerciseName: model?.name ?? "Exercise",
            setNumber: i + 1,
            setCount: ex.sets.count,
            weightKg: set.weight,
            reps: set.reps,
            isToFailure: model?.isToFailure ?? false
        )
    }

    /// Marks a set done (and earlier filled sets of the same exercise), then starts rest.
    /// Returns the new rest end in ms, if rest started.
    @discardableResult
    func completeSet(exerciseEntryId: String, setId: String, effort: Int? = nil, reps: Int? = nil) -> Double? {
        let now = UnitFormat.nowMs()
        var restEnd: Double?
        let restSeconds = profile.restSeconds
        updateActive { s in
            guard let ei = s.exercises.firstIndex(where: { $0.id == exerciseEntryId }),
                  let si = s.exercises[ei].sets.firstIndex(where: { $0.id == setId }) else { return }
            if let effort { s.exercises[ei].sets[si].effort = effort }
            if let reps, reps > 0 { s.exercises[ei].sets[si].reps = reps }
            s.exercises[ei].sets[si].done = true
            s.exercises[ei].sets[si].completedAt = now

            if s.exercises[ei].sets[si].pairedWith == nil {
                for j in 0..<si where !s.exercises[ei].sets[j].done && s.exercises[ei].sets[j].pairedWith == nil {
                    s.exercises[ei].sets[j].done = true
                    s.exercises[ei].sets[j].completedAt = now
                }
            }

            let followUp = SetOperations.hasFollowUp(in: s, exercise: s.exercises[ei], index: si)
            if !followUp && restSeconds > 0 {
                let end = now + Double(restSeconds) * 1000.0
                s.restEnd = end
                restEnd = end
            }
        }
        if let restEnd {
            scheduleRestNotification(endMs: restEnd)
        }
        return restEnd
    }

    /// Logs the next set as planned (optionally with different reps). Used outside the app UI.
    func quickLogNextSet(reps: Int? = nil) -> QuickLogResult {
        guard active != nil else { return .noWorkout }
        guard let next = nextPendingSet() else { return .allDone }
        let finalReps = reps ?? next.reps
        if next.isToFailure || finalReps <= 0 { return .needsApp }
        completeSet(exerciseEntryId: next.exerciseEntryId, setId: next.setId, reps: reps)
        return .logged(next)
    }

    /// Moves the running rest by `seconds` (negative shortens). Ending at or before now clears it.
    func adjustRest(seconds: Int) {
        var newEnd: Double?
        updateActive { s in
            guard let cur = s.restEnd else { return }
            let next = cur + Double(seconds) * 1000.0
            if next <= UnitFormat.nowMs() {
                s.restEnd = nil
            } else {
                s.restEnd = next
                newEnd = next
            }
        }
        if let newEnd {
            scheduleRestNotification(endMs: newEnd)
        } else {
            Task { await NotificationService.shared.cancelRestTimer() }
        }
    }

    func skipRest() {
        updateActive { $0.restEnd = nil }
        Task { await NotificationService.shared.cancelRestTimer() }
    }

    /// Rest-over alert that names the next set and carries the log actions.
    func scheduleRestNotification(endMs: Double) {
        let request = restAlertRequest()
        Task { await NotificationService.shared.scheduleRestDone(endMs: endMs, nextLine: request.line, hasNextSet: request.hasNext, canQuickLog: request.canLog) }
    }

    /// Awaitable version for background launches (notification actions, Live Activity buttons),
    /// where the process may suspend right after the action returns.
    func syncRestAlertNow() async {
        guard let end = active?.restEnd, end > UnitFormat.nowMs() else {
            await NotificationService.shared.cancelRestTimer()
            return
        }
        let request = restAlertRequest()
        await NotificationService.shared.scheduleRestDone(endMs: end, nextLine: request.line, hasNextSet: request.hasNext, canQuickLog: request.canLog)
    }

    /// Finishes a background action: alert scheduled, store on disk, Live Activity given time to update.
    func finishBackgroundAction() async {
        await syncRestAlertNow()
        await saveNow()
        // ponytail: activity update is fire-and-forget inside LiveSurfaces; a short grace period lets it land.
        try? await Task.sleep(for: .milliseconds(400))
    }

    private func restAlertRequest() -> (line: String, hasNext: Bool, canLog: Bool) {
        let next = nextPendingSet()
        let unit = weightUnit
        let workoutName = active?.name ?? "Workout"
        let canQuickLog = next.map { !$0.isToFailure && $0.reps > 0 } ?? false
        let line: String
        if let next {
            let plan = next.plan(unit: unit).map { " · \($0)" } ?? ""
            line = "\(next.exerciseName) · set \(next.setNumber) of \(next.setCount)\(plan)"
        } else {
            line = "All sets done. Finish \(workoutName) when you're ready."
        }
        return (line, next != nil, canQuickLog)
    }
}
