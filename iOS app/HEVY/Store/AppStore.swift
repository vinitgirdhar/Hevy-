import ActivityKit
import Foundation
import Observation
import SwiftUI

public struct ToastMessage: Identifiable, Equatable {
    public let id = UUID()
    public let text: String
    public let actionLabel: String?

    public static func == (lhs: ToastMessage, rhs: ToastMessage) -> Bool {
        lhs.id == rhs.id
    }
}

public struct ConfirmRequest: Identifiable {
    public let id = UUID()
    public let message: String
    public let okTitle: String
    public let destructive: Bool
    public let onConfirm: @MainActor () -> Void
}

@MainActor
@Observable
public final class AppStore {
    public static let quickLogName = "Quick Log"

    public var profile: Profile = Profile()
    public var exercises: [Exercise] = ExerciseCatalog.shared.defaultExercises
    public var routines: [Routine] = []
    public var sessions: [Session] = []
    public var active: Session? = nil

    public var isLoaded: Bool = false
    public var toast: ToastMessage? = nil
    public var confirmRequest: ConfirmRequest? = nil
    public var showWhatsNew: Bool = false
    public var showRecoveryAlert: Bool = false
    public var showRestoreSheet: Bool = false

    public private(set) var exerciseMap: [String: Exercise] = [:]

    private let persistence: PersistenceActor
    private var toastAction: (@MainActor () -> Void)?
    private var toastTask: Task<Void, Never>?
    private var cloudDebounceTask: Task<Void, Never>?
    private var loadTask: Task<Void, Never>?

    public static let whatsNewId = "2026-12-17"
    private let whatsNewKey = "hevy-whats-new"
    private let recoveryAlertKey = "hevy-recovery-alert"

    public init(persistence: PersistenceActor = PersistenceActor()) {
        self.persistence = persistence
        rebuildExerciseMap()
    }

    /// Safe to call more than once (UI start + a notification action launching the app in the background).
    public func loadInitialData() async {
        if isLoaded { return }
        if let loadTask { await loadTask.value; return }
        let task = Task { await performInitialLoad() }
        loadTask = task
        await task.value
    }

    /// Writes the store to disk now (background actions may be suspended before a debounced save).
    public func saveNow() async {
        guard isLoaded else { return } // never overwrite a store that failed to load
        let state = PersistedStoreState(profile: profile, exercises: exercises, routines: routines, sessions: sessions, active: active)
        await persistence.saveImmediately(state)
    }

    private func performInitialLoad() async {
        let (saved, corrupted) = await persistence.load()
        if let saved {
            self.profile = saved.profile
            let mine = saved.exercises
            let have = Set(mine.map(\.id))
            self.exercises = mine + ExerciseCatalog.shared.defaultExercises.filter { !have.contains($0.id) }
            rebuildExerciseMap()
            self.routines = saved.routines
            self.sessions = saved.sessions.map {
                BodyweightMath.stampBodyweight($0, exercises: exerciseMap, bodyKg: saved.profile.weightKg)
            }
            self.active = saved.active
        } else if corrupted {
            showToast("Saved log couldn’t be read — keeping existing file safe")
        }
        rebuildExerciseMap()
        isLoaded = true
        LiveSurfaces.shared.sync(self)
        evaluatePostBootPrompts()
        scheduleCloudBackup(delaySeconds: 3)
    }

    public func evaluatePostBootPrompts() {
        guard profile.isOnboarded else { return }
        if UserDefaults.standard.string(forKey: whatsNewKey) != Self.whatsNewId {
            showWhatsNew = true
        }
        if let code = profile.recoveryCode, !code.isEmpty,
           UserDefaults.standard.string(forKey: recoveryAlertKey) != "1" {
            showRecoveryAlert = true
        }
    }

    public func markWhatsNewSeen() {
        UserDefaults.standard.set(Self.whatsNewId, forKey: whatsNewKey)
        showWhatsNew = false
    }

    public func markRecoveryAlertSeen() {
        UserDefaults.standard.set("1", forKey: recoveryAlertKey)
        showRecoveryAlert = false
    }

    public func appDataSnapshot() -> AppData {
        AppData(profile: profile, exercises: exercises, routines: routines, sessions: sessions)
    }

    public var myExerciseIds: Set<String> {
        var ids = Set<String>()
        for e in exercises where e.isCustom { ids.insert(e.id) }
        for r in routines {
            for re in r.exercises { ids.insert(re.exerciseId) }
        }
        for s in sessions {
            for ex in s.exercises { ids.insert(ex.exerciseId) }
        }
        if let active {
            for ex in active.exercises { ids.insert(ex.exerciseId) }
        }
        return ids
    }

    public var allSessionsWithActive: [Session] {
        if let active {
            return sessions + [active]
        }
        return sessions
    }

    public var weightUnit: WeightUnit {
        profile.resolvedWeightUnit
    }

    // MARK: - Profile & Settings

    public func updateProfile(_ mutate: (inout Profile) -> Void) {
        mutate(&profile)
        persistAndSync()
    }

    // MARK: - Routines

    public func saveRoutine(_ r: Routine) {
        if let idx = routines.firstIndex(where: { $0.id == r.id }) {
            routines[idx] = r
        } else {
            routines.append(r)
        }
        persistAndSync()
    }

    public func deleteRoutine(_ id: String) {
        routines.removeAll { $0.id == id }
        persistAndSync()
    }

    public func restoreRoutine(_ r: Routine, at index: Int) {
        guard !routines.contains(where: { $0.id == r.id }) else { return }
        let clamped = min(max(0, index), routines.count)
        routines.insert(r, at: clamped)
        persistAndSync()
    }

    public func reorderRoutine(from: Int, to: Int) {
        guard from != to, routines.indices.contains(from), routines.indices.contains(to) else { return }
        let item = routines.remove(at: from)
        routines.insert(item, at: to)
        persistAndSync()
    }

    public func moveRoutines(from source: IndexSet, to destination: Int) {
        routines.move(fromOffsets: source, toOffset: destination)
        persistAndSync()
    }

    public func addRoutines(_ newRoutines: [Routine]) {
        routines.append(contentsOf: newRoutines)
        persistAndSync()
    }

    // MARK: - Exercises

    public func saveExercise(_ e: Exercise) {
        if let idx = exercises.firstIndex(where: { $0.id == e.id }) {
            exercises[idx] = e
        } else {
            exercises.append(e)
        }
        rebuildExerciseMap()
        persistAndSync()
    }

    public func deleteExercise(_ id: String) {
        exercises.removeAll { $0.id == id }
        routines = routines.map { r in
            var copy = r
            copy.exercises.removeAll { $0.exerciseId == id }
            return copy
        }
        rebuildExerciseMap()
        persistAndSync()
    }

    // MARK: - Active Workout & Sessions

    public func startWorkout(routineId: String?) {
        guard active == nil else { return }
        let r = routineId.flatMap { id in routines.first(where: { $0.id == id }) }
        let now = UnitFormat.nowMs()
        let unit = profile.resolvedWeightUnit

        let plannedExercises: [SessionExercise] = (r?.exercises ?? []).map { re in
            let suggestion = ProgressionEngine.suggestFor(
                sessions: sessions,
                exercise: exerciseMap[re.exerciseId],
                before: now,
                unit: unit
            )
            let count = ProgressionEngine.routineSetCount(
                sessions: sessions,
                routineId: r?.id,
                exerciseId: re.exerciseId,
                planned: re.sets
            )
            let sets = ProgressionEngine.plannedSets(suggestion, count: count, defaultReps: re.reps).map { p in
                SetEntry(id: UnitFormat.uid(), weight: p.weight, reps: p.reps, done: false)
            }
            return SessionExercise(id: UnitFormat.uid(), exerciseId: re.exerciseId, sets: sets)
        }

        active = Session(
            id: UnitFormat.uid(),
            name: r?.name ?? "Workout",
            routineId: r?.id,
            startedAt: now,
            exercises: plannedExercises
        )
        persistAndSync(syncCloud: false)
    }

    public func updateActive(_ mutate: (inout Session) -> Void) {
        guard var current = active else { return }
        mutate(&current)
        active = current
        persistAndSync(syncCloud: false)
    }

    @discardableResult
    public func finishWorkout(rating: Int?) -> Session? {
        guard let a = active else { return nil }
        let cleanedExercises: [SessionExercise] = a.exercises.compactMap { e in
            let doneSets = e.sets.filter(\.done)
            guard !doneSets.isEmpty else { return nil }
            var copy = e
            copy.sets = doneSets
            return copy
        }
        let cleaned = Session(
            id: a.id,
            name: a.name,
            routineId: a.routineId,
            startedAt: a.startedAt,
            endedAt: UnitFormat.nowMs(),
            exercises: cleanedExercises,
            restEnd: nil,
            rating: rating
        )
        let saved = BodyweightMath.stampBodyweight(cleaned, exercises: exerciseMap, bodyKg: profile.weightKg)
        active = nil
        Task {
            await NotificationService.shared.cancelRestTimer()
            await NotificationService.shared.clearLiveWorkoutBanner()
        }
        if !saved.exercises.isEmpty {
            sessions.append(saved)
            persistAndSync()
            return saved
        }
        persistAndSync(syncCloud: false)
        return nil
    }

    public func discardWorkout() {
        active = nil
        Task {
            await NotificationService.shared.cancelRestTimer()
            await NotificationService.shared.clearLiveWorkoutBanner()
        }
        persistAndSync(syncCloud: false)
    }

    public func deleteSession(_ id: String) {
        sessions.removeAll { $0.id == id }
        persistAndSync()
    }

    public func restoreSession(_ s: Session) {
        guard !sessions.contains(where: { $0.id == s.id }) else { return }
        sessions.append(s)
        sessions.sort { $0.startedAt < $1.startedAt }
        persistAndSync()
    }

    public func importSessions(_ incoming: [Session], newExercises: [Exercise]) {
        let have = Set(exercises.map(\.id))
        exercises.append(contentsOf: newExercises.filter { !have.contains($0.id) })
        rebuildExerciseMap()
        let stamped = incoming.map {
            BodyweightMath.stampBodyweight($0, exercises: exerciseMap, bodyKg: profile.weightKg)
        }
        sessions = (sessions + stamped).sorted { $0.startedAt < $1.startedAt }
        persistAndSync()
    }

    @discardableResult
    public func logSet(exerciseId: String, weight: Double, reps: Int, effort: Int? = nil) -> (sessionId: String, setId: String) {
        let now = UnitFormat.nowMs()
        let bw = BodyweightMath.bodyweightFor(exerciseMap[exerciseId], bodyKg: profile.weightKg)
        let entry = SetEntry(
            id: UnitFormat.uid(),
            weight: weight,
            reps: reps,
            done: true,
            completedAt: now,
            effort: effort,
            bw: bw
        )

        func addTo(_ sess: Session) -> Session {
            var copy = sess
            if let idx = copy.exercises.firstIndex(where: { $0.exerciseId == exerciseId }) {
                copy.exercises[idx].sets.append(entry)
            } else {
                copy.exercises.append(SessionExercise(id: UnitFormat.uid(), exerciseId: exerciseId, sets: [entry]))
            }
            return copy
        }

        if let cur = active {
            active = addTo(cur)
            persistAndSync(syncCloud: false)
            return (cur.id, entry.id)
        }

        let dayStart = StatsEngine.startOfDay(now)
        if let idx = sessions.firstIndex(where: { $0.name == Self.quickLogName && $0.startedAt >= dayStart }) {
            var updated = addTo(sessions[idx])
            updated.endedAt = now
            sessions[idx] = updated
            persistAndSync()
            return (updated.id, entry.id)
        }

        let fresh = addTo(Session(id: UnitFormat.uid(), name: Self.quickLogName, startedAt: now, endedAt: now, exercises: []))
        sessions.append(fresh)
        persistAndSync()
        return (fresh.id, entry.id)
    }

    public func updateSet(sessionId: String, setId: String, patch: SetPatch, exerciseId: String? = nil) {
        if let cur = active, cur.id == sessionId {
            active = SetOperations.editSessionSet(cur, setId: setId, patch: patch, exerciseId: exerciseId, dropEmpty: false)
            persistAndSync(syncCloud: false)
            return
        }
        sessions = sessions.compactMap { s in
            guard s.id == sessionId else { return s }
            let edited = SetOperations.editSessionSet(s, setId: setId, patch: patch, exerciseId: exerciseId, dropEmpty: true)
            return edited.exercises.isEmpty ? nil : edited
        }
        persistAndSync()
    }

    public func deleteSet(sessionId: String, setId: String) {
        if let cur = active, cur.id == sessionId {
            active = SetOperations.removeSessionSet(cur, setId: setId, dropEmpty: false)
            persistAndSync(syncCloud: false)
            return
        }
        sessions = sessions.compactMap { s in
            guard s.id == sessionId else { return s }
            let updated = SetOperations.removeSessionSet(s, setId: setId, dropEmpty: true)
            return updated.exercises.isEmpty ? nil : updated
        }
        persistAndSync()
    }

    // MARK: - Backup / Demo / Reset

    public func importData(_ data: AppData) {
        profile = data.profile
        let have = Set(data.exercises.map(\.id))
        exercises = data.exercises + ExerciseCatalog.shared.defaultExercises.filter { !have.contains($0.id) }
        rebuildExerciseMap()
        routines = data.routines
        sessions = data.sessions.map {
            BodyweightMath.stampBodyweight($0, exercises: exerciseMap, bodyKg: data.profile.weightKg)
        }
        persistAndSync()
    }

    public func loadDemoData() {
        let baseRoutines = routines.isEmpty ? SeedData.starterRoutines() : routines
        routines = baseRoutines
        let demo = SeedData.demoSessions(routines: baseRoutines, exercises: exerciseMap, now: UnitFormat.nowMs())
        sessions.append(contentsOf: demo)
        persistAndSync()
    }

    public func deleteAccountEverywhere() async throws {
        try await CloudBackupService.shared.deleteCloudAccount()
        await persistence.wipeAll()
        UserDefaults.standard.removeObject(forKey: whatsNewKey)
        UserDefaults.standard.removeObject(forKey: recoveryAlertKey)
        profile = Profile()
        exercises = ExerciseCatalog.shared.defaultExercises
        rebuildExerciseMap()
        routines = []
        sessions = []
        active = nil
    }

    // MARK: - Lifecycle & Persistence

    public func flushOnBackground() {
        let state = PersistedStoreState(profile: profile, exercises: exercises, routines: routines, sessions: sessions, active: active)
        LiveSurfaces.shared.publishWidgets(self)
        let lastWorkoutAt = sessions.filter { $0.endedAt != nil }.map(\.startedAt).max()
        let streak = StatsEngine.weeklyStreak(sessions, goal: profile.weeklyGoal, now: UnitFormat.nowMs()).current
        Task {
            await persistence.saveImmediately(state)
            if let active {
                // the Live Activity already shows the workout; the banner is the fallback when it is off
                if !ActivityAuthorizationInfo().areActivitiesEnabled {
                    await NotificationService.shared.scheduleLiveWorkoutBanner(session: active, exercises: exerciseMap)
                }
            } else {
                await NotificationService.shared.scheduleWorkoutReminder(lastWorkoutMs: lastWorkoutAt, streak: streak)
            }
            if profile.isOnboarded {
                await runCloudBackup()
            }
        }
    }

    public func handleForeground() {
        Task {
            await NotificationService.shared.clearLiveWorkoutBanner()
        }
    }

    private func persistAndSync(syncCloud: Bool = true) {
        let state = PersistedStoreState(profile: profile, exercises: exercises, routines: routines, sessions: sessions, active: active)
        Task {
            await persistence.scheduleSave(state)
        }
        LiveSurfaces.shared.sync(self)
        if syncCloud && profile.isOnboarded {
            scheduleCloudBackup(delaySeconds: 4)
        }
    }

    public func scheduleCloudBackup(delaySeconds: UInt64 = 4) {
        guard CloudBackupService.shared.isConfigured, profile.isOnboarded else { return }
        cloudDebounceTask?.cancel()
        cloudDebounceTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: delaySeconds * 1_000_000_000)
            guard !Task.isCancelled else { return }
            await self?.runCloudBackup()
        }
    }

    public func runCloudBackup() async {
        guard CloudBackupService.shared.isConfigured, profile.isOnboarded else { return }
        var code = profile.recoveryCode
        if code == nil || code!.isEmpty {
            let generated = RecoveryCodeService.newRecoveryCode()
            profile.recoveryCode = generated
            code = generated
            let state = PersistedStoreState(profile: profile, exercises: exercises, routines: routines, sessions: sessions, active: active)
            await persistence.scheduleSave(state)
            if UserDefaults.standard.string(forKey: recoveryAlertKey) != "1" {
                showRecoveryAlert = true
            }
        }
        guard let finalCode = code else { return }
        let snap = appDataSnapshot()
        try? await CloudBackupService.shared.backupNow(data: snap, recoveryCode: finalCode)
    }

    private func rebuildExerciseMap() {
        exerciseMap = Dictionary(exercises.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    }

    // MARK: - Toast & Confirm Helpers

    public func showToast(_ text: String, actionLabel: String? = nil, action: (@MainActor () -> Void)? = nil) {
        toastTask?.cancel()
        toastAction = action
        withAnimation(.spring(duration: 0.35, bounce: 0.25)) {
            toast = ToastMessage(text: text, actionLabel: actionLabel)
        }
        toastTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: actionLabel != nil ? 4_500_000_000 : 2_400_000_000)
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.25)) {
                self?.toast = nil
            }
            self?.toastAction = nil
        }
    }

    public func triggerToastAction() {
        let act = toastAction
        toastTask?.cancel()
        toastAction = nil
        withAnimation(.easeOut(duration: 0.2)) { toast = nil }
        act?()
    }

    public func confirm(
        _ message: String,
        okTitle: String = "Confirm",
        destructive: Bool = false,
        onConfirm: @escaping @MainActor () -> Void
    ) {
        confirmRequest = ConfirmRequest(message: message, okTitle: okTitle, destructive: destructive, onConfirm: onConfirm)
    }
}
