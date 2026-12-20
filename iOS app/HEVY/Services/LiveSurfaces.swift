import ActivityKit
import Foundation
import os
import WidgetKit

/// Owns the workout Live Activity (Lock Screen + Dynamic Island). Serialised so updates land in order.
actor WorkoutActivityController {
    static let shared = WorkoutActivityController()

    private var lastSessionId: String?
    private var lastState: WorkoutActivityAttributes.ContentState?

    func apply(attributes: WorkoutActivityAttributes?, state: WorkoutActivityAttributes.ContentState?) async {
        let running = Activity<WorkoutActivityAttributes>.activities
        guard let attributes, let state else {
            lastSessionId = nil
            lastState = nil
            for activity in running {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            return
        }

        var current: Activity<WorkoutActivityAttributes>?
        for activity in running {
            if current == nil && activity.attributes.sessionId == attributes.sessionId {
                current = activity
            } else {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }

        // stale when the rest runs out, so the Lock Screen swaps the countdown for the workout clock
        let content = ActivityContent(state: state, staleDate: state.restEnd)
        if let current {
            guard lastSessionId != attributes.sessionId || lastState != state else { return }
            lastSessionId = attributes.sessionId
            lastState = state
            await current.update(content)
            return
        }

        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        do {
            _ = try Activity.request(attributes: attributes, content: content, pushType: nil)
            lastSessionId = attributes.sessionId
            lastState = state
        } catch {
            Logger(subsystem: "app.hevy.ios", category: "live-surfaces").error("Live Activity request failed: \(error.localizedDescription, privacy: .public)")
        }
    }
}

/// Mirrors the store into the Live Activity and the widgets. Called from every store save.
@MainActor
final class LiveSurfaces {
    static let shared = LiveSurfaces()

    private var restStart: Date?
    private var restEndSeen: Double?
    private var widgetTask: Task<Void, Never>?
    private var lastSnapshot: WidgetSnapshot?

    func sync(_ store: AppStore) {
        syncActivity(store)
        scheduleWidgets(store)
    }

    // MARK: Live Activity

    private func syncActivity(_ store: AppStore) {
        guard let active = store.active else {
            restStart = nil
            restEndSeen = nil
            Task { await WorkoutActivityController.shared.apply(attributes: nil, state: nil) }
            return
        }

        let now = UnitFormat.nowMs()
        var restEnd: Date?
        if let end = active.restEnd, end > now {
            // a fresh rest starts the countdown ring now; ±15s on a running rest keeps its start
            let previousStillRunning = (restEndSeen ?? 0) > now
            if restStart == nil || !previousStillRunning {
                restStart = Date()
            }
            restEndSeen = end
            restEnd = Date(timeIntervalSince1970: end / 1000)
        } else {
            restStart = nil
            restEndSeen = nil
        }

        let total = active.exercises.reduce(0) { $0 + $1.sets.count }
        let done = active.exercises.reduce(0) { $0 + $1.sets.filter(\.done).count }
        var exercise = active.exercises.last.map { store.exerciseMap[$0.exerciseId]?.name ?? "Exercise" } ?? "Add an exercise"
        var detail = total == 0 ? "No sets yet" : "All sets done"
        for ex in active.exercises {
            if let i = ex.sets.firstIndex(where: { !$0.done }) {
                exercise = store.exerciseMap[ex.exerciseId]?.name ?? "Exercise"
                detail = "Set \(i + 1) of \(ex.sets.count)"
                break
            }
        }

        let next = store.nextPendingSet()
        let attributes = WorkoutActivityAttributes(
            sessionId: active.id,
            workoutName: active.name,
            accentHex: ThemeEngine.activeAccent(for: store.profile).hex
        )
        let state = WorkoutActivityAttributes.ContentState(
            startedAt: Date(timeIntervalSince1970: active.startedAt / 1000),
            exercise: exercise,
            detail: detail,
            doneSets: done,
            totalSets: total,
            restStart: restEnd == nil ? nil : restStart,
            restEnd: restEnd,
            nextPlan: next?.plan(unit: store.weightUnit),
            canLog: next.map { !$0.isToFailure && $0.reps > 0 } ?? false
        )
        Task { await WorkoutActivityController.shared.apply(attributes: attributes, state: state) }
    }

    // MARK: Widgets

    private func scheduleWidgets(_ store: AppStore) {
        widgetTask?.cancel()
        widgetTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            guard !Task.isCancelled else { return }
            self?.publishWidgets(store)
        }
    }

    /// Writes the snapshot now (used when the app goes to the background).
    func publishWidgets(_ store: AppStore) {
        widgetTask?.cancel()
        widgetTask = nil
        let snapshot = Self.snapshot(store)
        guard snapshot != lastSnapshot else { return }
        lastSnapshot = snapshot
        SharedStore.save(snapshot)
        WidgetCenter.shared.reloadAllTimelines()
    }

    static func snapshot(_ store: AppStore) -> WidgetSnapshot {
        let now = UnitFormat.nowMs()
        let profile = store.profile
        let unit = profile.resolvedWeightUnit
        let streak = StatsEngine.weeklyStreak(store.sessions, goal: profile.weeklyGoal, now: now)
        let dayStart = StatsEngine.startOfDay(now)
        let today = StatsEngine.summarize(StatsEngine.sessionsOnDay(store.allSessionsWithActive, day: dayStart))
        let last = store.sessions.filter { $0.endedAt != nil }.max { $0.startedAt < $1.startedAt }

        let statuses = RecoveryEngine.analyzeMuscles(
            sessions: store.allSessionsWithActive,
            exercises: store.exerciseMap,
            at: now,
            profile: RecoveryProfile.from(profile)
        )
        let ready = RecoveryEngine.suggestNext(
            statuses: statuses,
            routines: store.routines,
            exercises: store.exerciseMap,
            calibrated: RecoveryEngine.calibration(store.sessions).calibrated
        )
        let tired = statuses
            .filter { $0.state != .fresh && $0.pct < 100 }
            .sorted { $0.pct < $1.pct }
            .prefix(4)
            .map { WidgetSnapshot.MuscleChip(name: $0.name, pct: $0.pct) }

        let weekStart = StatsEngine.startOfWeek(now)
        var weekDays: [Bool] = []
        var weekLabels: [String] = []
        let symbols = Calendar.current.veryShortStandaloneWeekdaySymbols
        for i in 0..<7 {
            let d = StatsEngine.addDays(weekStart, i)
            weekDays.append(!StatsEngine.sessionsOnDay(store.sessions, day: d).isEmpty)
            let wd = Calendar.current.component(.weekday, from: Date(timeIntervalSince1970: d / 1000))
            weekLabels.append(symbols[(wd - 1) % 7])
        }
        let lastSum = last.map { StatsEngine.summarize([$0]) }
        let lastPRs = last.map { StatsEngine.sessionPRs($0, all: store.sessions).count } ?? 0
        let routines = store.routines.prefix(4).map {
            WidgetSnapshot.RoutineChip(id: $0.id, name: $0.name, colorHex: $0.color.hex, exercises: $0.exercises.count)
        }

        return WidgetSnapshot(
            streak: streak.current,
            weekDone: streak.thisWeek,
            weekGoal: streak.goal,
            day: Date(timeIntervalSince1970: dayStart / 1000),
            todaySets: today.sets,
            todayVolume: UnitFormat.fmtVolume(Double(today.volume), unit: unit),
            todayMinutes: Int((today.durationMs / 60_000).rounded()),
            lastWorkout: last?.name,
            lastWorkoutAt: last.map { Date(timeIntervalSince1970: $0.startedAt / 1000) },
            readyLabel: ready?.label,
            readyScore: ready?.score,
            muscles: Array(tired),
            accentHex: ThemeEngine.activeAccent(for: profile).hex,
            activeName: store.active?.name,
            activeStartedAt: store.active.map { Date(timeIntervalSince1970: $0.startedAt / 1000) },
            weekDays: weekDays,
            weekLabels: weekLabels,
            lastSets: lastSum?.sets ?? 0,
            lastVolume: lastSum.map { UnitFormat.fmtVolume(Double($0.volume), unit: unit) },
            lastMinutes: lastSum.map { Int(($0.durationMs / 60_000).rounded()) },
            lastPRs: lastPRs,
            routines: Array(routines)
        )
    }
}
