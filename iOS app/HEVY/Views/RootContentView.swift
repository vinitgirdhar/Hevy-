import SwiftUI

public struct RootContentView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.colorScheme) private var systemScheme
    @Environment(\.scenePhase) private var scenePhase

    @State private var booting: Bool = true
    @State private var pendingLink: URL?

    private var palette: AppPalette {
        AppPalette.make(profile: store.profile, systemScheme: systemScheme)
    }

    public var body: some View {
        ZStack {
            if store.isLoaded {
                if store.profile.isOnboarded {
                    mainTabShell()
                } else {
                    OnboardingView(palette: palette)
                        .hevyKeyboardDone()
                }
            } else {
                Color.black.ignoresSafeArea()
            }

            // Overlays (What's New, Recovery Alert, Restore Cloud)
            if store.showWhatsNew && !booting && store.profile.isOnboarded {
                Color.black.opacity(0.55)
                    .ignoresSafeArea()
                    .onTapGesture { store.markWhatsNewSeen() }
                WhatsNewSheetView(palette: palette) {
                    store.markWhatsNewSeen()
                }
                .transition(.scale(scale: 0.94).combined(with: .opacity))
            }

            if store.showRecoveryAlert && !booting && !store.showWhatsNew && store.profile.isOnboarded,
               let code = store.profile.recoveryCode, !code.isEmpty {
                Color(red: 40/255, green: 0, blue: 4/255, opacity: 0.72)
                    .ignoresSafeArea()
                RecoveryAlertSheetView(
                    code: code,
                    palette: palette,
                    onCopy: { store.showToast("Recovery code copied") },
                    onAcknowledge: { store.markRecoveryAlertSeen() }
                )
                .transition(.scale(scale: 0.94).combined(with: .opacity))
            }

            if store.showRestoreSheet {
                Color.black.opacity(0.6)
                    .ignoresSafeArea()
                    .onTapGesture { store.showRestoreSheet = false }
                RestoreCloudSheetView(palette: palette) {
                    store.showRestoreSheet = false
                }
                .transition(.scale(scale: 0.94).combined(with: .opacity))
            }

            // Boot Splash
            if booting {
                BootSplashView(isDark: palette.isDark) {
                    booting = false
                }
            }

            // Global Floating Liquid Glass Toast
            if let toast = store.toast {
                VStack {
                    ToastBannerView(toast: toast, palette: palette) {
                        store.triggerToastAction()
                    }
                    .padding(.top, 10.8)
                    Spacer()
                }
                .zIndex(900)
            }
        }
        .preferredColorScheme(store.profile.theme.colorScheme)
        .tint(palette.accentText)
        .confirmationDialog(
            store.confirmRequest?.message ?? "",
            isPresented: Binding(
                get: { store.confirmRequest != nil },
                set: { if !$0 { store.confirmRequest = nil } }
            ),
            titleVisibility: .visible
        ) {
            if let req = store.confirmRequest {
                Button(req.okTitle, role: req.destructive ? .destructive : nil) {
                    let action = req.onConfirm
                    store.confirmRequest = nil
                    action()
                }
                Button("Cancel", role: .cancel) {
                    store.confirmRequest = nil
                }
            }
        }
        .task {
            await store.loadInitialData()
        }
        .onOpenURL { url in
            pendingLink = url
            openPendingLink()
        }
        .onChange(of: store.isLoaded) { _, _ in
            openPendingLink()
        }
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .background, .inactive:
                store.flushOnBackground()
            case .active:
                store.handleForeground()
                checkPendingAIPlanOffer()
            @unknown default:
                break
            }
        }
    }

    // MARK: - Main 4-Tab iOS 26 Liquid Glass Shell

    private func mainTabShell() -> some View {
        let showMiniBar = store.active != nil && !router.workoutOpen
        let tabBinding = Binding<AppTab>(get: { router.tab }, set: { router.tab = $0 })
        let workoutOpenBinding = Binding<Bool>(get: { router.workoutOpen }, set: { router.workoutOpen = $0 })
        let mainSheetBinding = Binding<SheetRoute?>(
            get: { router.workoutOpen ? nil : router.activeSheet },
            set: { if !router.workoutOpen { router.activeSheet = $0 } }
        )
        let workoutSheetBinding = Binding<SheetRoute?>(
            get: { router.workoutOpen ? router.activeSheet : nil },
            set: { if router.workoutOpen { router.activeSheet = $0 } }
        )
        let secondaryBinding = Binding<SheetRoute?>(
            get: { router.secondarySheet },
            set: { router.secondarySheet = $0 }
        )

        return TabView(selection: tabBinding) {
            Tab(AppTab.sets.label, systemImage: AppTab.sets.symbol, value: AppTab.sets) {
                NavigationStack(path: router.bindingPath(for: .sets)) {
                    SetsTabView(palette: palette)
                        .navigationDestination(for: PushRoute.self) { dest in
                            pushDestinationView(dest)
                        }
                }
            }

            Tab(AppTab.sessions.label, systemImage: AppTab.sessions.symbol, value: AppTab.sessions) {
                NavigationStack(path: router.bindingPath(for: .sessions)) {
                    SessionsTabView(palette: palette)
                        .navigationDestination(for: PushRoute.self) { dest in
                            pushDestinationView(dest)
                        }
                }
            }

            Tab(AppTab.body.label, systemImage: AppTab.body.symbol, value: AppTab.body) {
                NavigationStack(path: router.bindingPath(for: .body)) {
                    BodyTabView(palette: palette)
                        .navigationDestination(for: PushRoute.self) { dest in
                            pushDestinationView(dest)
                        }
                }
            }

            Tab(AppTab.today.label, systemImage: AppTab.today.symbol, value: AppTab.today) {
                NavigationStack(path: router.bindingPath(for: .today)) {
                    TodayTabView(palette: palette)
                        .navigationDestination(for: PushRoute.self) { dest in
                            pushDestinationView(dest)
                        }
                }
            }
        }
        .tabBarMinimizeBehavior(.never)
        .modifier(WorkoutMiniAccessoryModifier(isEnabled: showMiniBar) {
            if let active = store.active {
                miniWorkoutAccessory(active: active)
            }
        })
        .sheet(item: mainSheetBinding, onDismiss: { router.sheetDidDismiss() }) { sheet in
            sheetContentView(sheet)
                .hevyKeyboardDone()
                .sheet(item: secondaryBinding, onDismiss: { router.sheetDidDismiss() }) { nested in
                    sheetContentView(nested)
                        .hevyKeyboardDone()
                }
        }
        .fullScreenCover(isPresented: workoutOpenBinding) {
            WorkoutLoggerView(palette: palette)
                .hevyKeyboardDone()
                .sheet(item: workoutSheetBinding, onDismiss: { router.sheetDidDismiss() }) { sheet in
                    sheetContentView(sheet)
                .hevyKeyboardDone()
                        .sheet(item: secondaryBinding, onDismiss: { router.sheetDidDismiss() }) { nested in
                            sheetContentView(nested)
                        .hevyKeyboardDone()
                        }
                }
        }
    }

    // MARK: - Active Workout MiniBar Accessory

    private func miniWorkoutAccessory(active: Session) -> some View {
        TimelineView(.periodic(from: .now, by: 1.0)) { tl in
            let nowMs = tl.date.timeIntervalSince1970 * 1000.0
            let done = active.exercises.reduce(0) { $0 + $1.sets.filter(\.done).count }
            Button {
                Haptics.tap()
                router.workoutOpen = true
            } label: {
                HStack(spacing: 9) {
                    Circle()
                        .fill(palette.good)
                        .frame(width: 8.1, height: 8.1)
                    VStack(alignment: .leading, spacing: 0.9) {
                        Text(active.name)
                            .font(.system(size: 12.6, weight: .bold))
                            .foregroundStyle(palette.text)
                            .lineLimit(1)
                        Text("\(UnitFormat.fmtClock(nowMs - active.startedAt)) · \(done) sets")
                            .font(.system(size: 10.8, weight: .medium).monospacedDigit())
                            .foregroundStyle(palette.text2)
                    }
                    Spacer()
                    Image(systemName: "chevron.up")
                        .font(.system(size: 12.6, weight: .bold))
                        .foregroundStyle(palette.onAccent)
                        .frame(width: 28.8, height: 28.8)
                        .background(Circle().fill(palette.accentColor))
                }
                .padding(.horizontal, 12.6)
                .padding(.vertical, 5.4)
            }
            .buttonStyle(.hevyPress)
        }
    }

    // MARK: - Push & Sheet Route Resolvers

    @ViewBuilder
    private func pushDestinationView(_ route: PushRoute) -> some View {
        switch route {
        case .routine(let id):
            RoutineDetailView(routineId: id, palette: palette)
        case .exercises(let library):
            ExercisesListView(library: library, palette: palette)
        case .exercise(let id, let pane):
            ExerciseDetailView(exerciseId: id, initialPane: pane, palette: palette)
        case .editSet(let exerciseId, let sessionId, let setId):
            EditSetView(initialExerciseId: exerciseId, sessionId: sessionId, setId: setId, palette: palette)
        case .session(let id):
            SessionDetailView(sessionId: id, palette: palette)
        case .metric(let metric):
            MetricDetailView(metric: metric, palette: palette)
        case .account:
            AccountView(palette: palette)
        case .about:
            AboutView(palette: palette)
        case .backdrops:
            BackdropStudioView(palette: palette)
        case .exportData(let format):
            ExportDataView(initialFormat: format, palette: palette)
        case .importApps:
            ImportWorkoutsView(palette: palette)
        }
    }

    @ViewBuilder
    private func sheetContentView(_ sheet: SheetRoute) -> some View {
        Group {
            switch sheet {
            case .routineEdit(let id):
                RoutineEditorView(routineId: id, palette: palette)
            case .planWizard:
                PlanWizardView(palette: palette)
            case .picker(let req):
                ExercisePickerView(request: req, palette: palette)
            case .exerciseNew(let initialName, let onCreated):
                ExerciseNewView(initialName: initialName, onCreated: onCreated, palette: palette)
            case .settings:
                SettingsView(palette: palette)
            case .streak:
                StreakSheetView(palette: palette)
            case .aiCoach:
                AISheetView(palette: palette)
            case .planImport(let text):
                PlanImportView(text: text, palette: palette)
            case .share(let target):
                ShareCardsView(target: target, palette: palette)
            case .muscle(let id, let at):
                MuscleDetailView(muscleId: id, at: at, palette: palette)
            case .calendar(let req):
                CalendarSheetView(palette: palette, onPick: req.onPick)
            case .deleteAccount:
                NavigationStack {
                    DeleteAccountView(palette: palette)
                }
            case .recordSet(let exerciseId):
                RecordSetSheetView(exerciseId: exerciseId, palette: palette)
                    .presentationDetents([.fraction(0.68), .large])
                    .presentationDragIndicator(.visible)
            case .startSession:
                StartSessionSheetView(palette: palette)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            case .effort(let req):
                EffortSheetView(request: req, palette: palette)
                    .presentationDetents([.fraction(0.55)])
                    .presentationDragIndicator(.visible)
            case .planPaste:
                PlanPasteSheetView(palette: palette)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            case .form(let exerciseId):
                FormSheetView(exerciseId: exerciseId, palette: palette)
                    .presentationDetents([.fraction(0.72), .large])
                    .presentationDragIndicator(.visible)
            case .reorderWorkout:
                ReorderWorkoutSheetView(palette: palette)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            case .finishWorkout(let req):
                FinishWorkoutSheetView(request: req, palette: palette)
                    .presentationDetents([.fraction(0.76), .large])
                    .presentationDragIndicator(.visible)
            }
        }
        .preferredColorScheme(store.profile.theme.colorScheme)
        .tint(palette.accentText)
    }

    /// Widget and Live Activity links (`hevy://start`, `workout`, `body`, `today`). Held until the store
    /// has loaded, since a cold launch from a widget delivers the link before the data is read.
    private func openPendingLink() {
        guard let url = pendingLink, store.isLoaded else { return }
        pendingLink = nil
        guard url.scheme == "hevy", store.profile.isOnboarded else { return }
        switch url.host {
        case "start":
            if store.active != nil {
                router.clearAllAndGo(openWorkout: true)
            } else {
                router.startRoutineFlow(routineId: nil, store: store)
            }
        case "workout":
            if store.active != nil {
                router.clearAllAndGo(openWorkout: true)
            }
        case "body":
            router.clearAllAndGo(tab: .body)
        case "today":
            router.clearAllAndGo(tab: .today)
        default:
            break
        }
    }

    private func checkPendingAIPlanOffer() {
        guard store.profile.isOnboarded, !booting else { return }
        guard PlanImportService.shouldOfferPlan() else { return }
        guard router.activeSheet == nil && !router.workoutOpen else { return }
        PlanImportService.snoozePlan()
        router.present(.planPaste)
    }
}

private struct WorkoutMiniAccessoryModifier<Accessory: View>: ViewModifier {
    let isEnabled: Bool
    @ViewBuilder let accessory: () -> Accessory

    func body(content: Content) -> some View {
        if #available(iOS 26.1, *) {
            content.tabViewBottomAccessory(isEnabled: isEnabled) {
                accessory()
            }
        } else {
            content.overlay(alignment: .bottom) {
                if isEnabled {
                    accessory()
                        .glassEffect(.regular.interactive(), in: .capsule)
                        .shadow(color: .black.opacity(0.35), radius: 16, y: 6)
                        .padding(.horizontal, 16)
                        .padding(.bottom, 57.6)
                }
            }
        }
    }
}
