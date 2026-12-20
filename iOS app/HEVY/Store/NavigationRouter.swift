import Foundation
import Observation
import SwiftUI

public enum AppTab: String, CaseIterable, Hashable, Sendable, Identifiable {
    case sets
    case sessions
    case body
    case today

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .sets: "Sets"
        case .sessions: "Sessions"
        case .body: "Body"
        case .today: "Today"
        }
    }

    public var symbol: String {
        switch self {
        case .sets: "dumbbell.fill"
        case .sessions: "timer"
        case .body: "figure.stand"
        case .today: "list.bullet.rectangle"
        }
    }
}

public enum ShareTarget: Hashable, Sendable {
    case session(id: String)
    case routine(id: String)
    case day(day: Double, title: String)
}

public enum ExercisePane: String, CaseIterable, Hashable, Sendable {
    case sets, chart, muscles, records
}

public enum PushRoute: Hashable, Sendable {
    case routine(id: String)
    case exercises(library: Bool)
    case exercise(id: String, pane: ExercisePane = .sets)
    case editSet(exerciseId: String, sessionId: String? = nil, setId: String? = nil)
    case session(id: String)
    case metric(StatsMetric)
    case account
    case about
    case backdrops
    case exportData(format: ExportFormat)
    case importApps
}

public enum ExportFormat: String, CaseIterable, Hashable, Sendable {
    case csv, json
}

public struct PickerRequest: Identifiable {
    public let id = UUID()
    public let title: String
    public let suggest: [SupersetPick]
    public let single: Bool
    public let onPick: @MainActor ([String]) -> Void
}

public struct EffortRequest: Identifiable {
    public let id = UUID()
    public let title: String
    public let value: Int?
    public let onPick: @MainActor (Int) -> Void
}

public struct CalendarRequest: Identifiable {
    public let id = UUID()
    public let onPick: @MainActor (Double) -> Void
}

public struct FinishWorkoutRequest: Identifiable {
    public let id = UUID()
    public let dropped: Int
    public let onFinish: @MainActor (Int?) -> Void
}

public enum SheetRoute: Identifiable {
    case routineEdit(id: String?)
    case planWizard
    case picker(PickerRequest)
    case exerciseNew(initialName: String?, onCreated: (@MainActor (String) -> Void)?)
    case settings
    case streak
    case aiCoach
    case planImport(text: String)
    case share(ShareTarget)
    case muscle(id: MuscleId, at: Double)
    case calendar(CalendarRequest)
    case deleteAccount
    case recordSet(exerciseId: String)
    case startSession
    case effort(EffortRequest)
    case planPaste
    case form(exerciseId: String)
    case reorderWorkout
    case finishWorkout(FinishWorkoutRequest)

    public var id: String {
        switch self {
        case .routineEdit(let id): "routineEdit-\(id ?? "new")"
        case .planWizard: "planWizard"
        case .picker(let r): "picker-\(r.id)"
        case .exerciseNew(let n, _): "exerciseNew-\(n ?? "")"
        case .settings: "settings"
        case .streak: "streak"
        case .aiCoach: "aiCoach"
        case .planImport(let t): "planImport-\(t.hashValue)"
        case .share(let w): "share-\(w.hashValue)"
        case .muscle(let id, let at): "muscle-\(id.rawValue)-\(Int64(at))"
        case .calendar(let r): "calendar-\(r.id)"
        case .deleteAccount: "deleteAccount"
        case .recordSet(let id): "recordSet-\(id)"
        case .startSession: "startSession"
        case .effort(let r): "effort-\(r.id)"
        case .planPaste: "planPaste"
        case .form(let id): "form-\(id)"
        case .reorderWorkout: "reorderWorkout"
        case .finishWorkout(let r): "finishWorkout-\(r.id)"
        }
    }

    public var isHalfSheet: Bool {
        switch self {
        case .recordSet, .startSession, .effort, .planPaste, .form, .reorderWorkout, .finishWorkout:
            return true
        default:
            return false
        }
    }
}

@MainActor
@Observable
public final class NavigationRouter {
    public var tab: AppTab = .sets
    public var paths: [AppTab: [PushRoute]] = [:]
    public var activeSheet: SheetRoute? = nil
    public var secondarySheet: SheetRoute? = nil
    /// Shown once the sheet being closed has finished its dismissal (see `replaceSheet`).
    private var pendingSheet: SheetRoute? = nil
    public var workoutOpen: Bool = false
    private var pendingWorkoutOpen = false

    public func bindingPath(for t: AppTab) -> Binding<[PushRoute]> {
        Binding(
            get: { self.paths[t] ?? [] },
            set: { self.paths[t] = $0 }
        )
    }

    public func push(_ route: PushRoute) {
        paths[tab, default: []].append(route)
    }

    public func pop() {
        if secondarySheet != nil {
            secondarySheet = nil
            return
        }
        if activeSheet != nil {
            activeSheet = nil
            return
        }
        if !(paths[tab]?.isEmpty ?? true) {
            paths[tab]?.removeLast()
        }
    }

    public func present(_ sheet: SheetRoute) {
        if activeSheet != nil {
            secondarySheet = sheet
        } else {
            activeSheet = sheet
        }
    }

    /// Swaps the top sheet for another. SwiftUI drops a sheet presented while the previous one is still
    /// animating away, so the next one waits for the dismissal callback instead of a fixed delay.
    public func replaceSheet(with sheet: SheetRoute) {
        if secondarySheet != nil {
            pendingSheet = sheet
            secondarySheet = nil
        } else if activeSheet != nil {
            pendingSheet = sheet
            activeSheet = nil
        } else {
            present(sheet)
        }
    }

    /// Called from every sheet's `onDismiss`.
    public func sheetDidDismiss() {
        if pendingWorkoutOpen, activeSheet == nil, secondarySheet == nil {
            pendingWorkoutOpen = false
            workoutOpen = true
            return
        }
        guard let next = pendingSheet else { return }
        pendingSheet = nil
        present(next)
    }

    public func dismissSheets() {
        secondarySheet = nil
        activeSheet = nil
    }

    public func clearAllAndGo(tab newTab: AppTab? = nil, openWorkout: Bool = false) {
        // A cover presented while a sheet is still animating away is dropped: wait for onDismiss.
        let sheetShowing = activeSheet != nil || secondarySheet != nil
        pendingWorkoutOpen = false
        secondarySheet = nil
        activeSheet = nil
        pendingSheet = nil
        for t in AppTab.allCases { paths[t] = [] }
        if let newTab { self.tab = newTab }
        if openWorkout && sheetShowing && !workoutOpen {
            pendingWorkoutOpen = true
            // Fallback if onDismiss never fires (sheet never fully appeared).
            Task { @MainActor [weak self] in
                try? await Task.sleep(for: .seconds(1))
                guard let self, self.pendingWorkoutOpen else { return }
                self.pendingWorkoutOpen = false
                self.workoutOpen = true
            }
        } else {
            self.workoutOpen = openWorkout
        }
    }

    /// Launches a routine (or empty workout if routineId == nil), prompting if one is already running.
    public func startRoutineFlow(routineId: String?, store: AppStore) {
        if store.active != nil {
            store.confirm("A workout is already in progress. Resume it?", okTitle: "Resume workout", destructive: false) { [weak self] in
                Haptics.tap()
                self?.clearAllAndGo(openWorkout: true)
            }
            return
        }
        store.startWorkout(routineId: routineId)
        Haptics.tap()
        Task { await NotificationService.shared.requestPermission() }
        clearAllAndGo(openWorkout: true)
    }
}
