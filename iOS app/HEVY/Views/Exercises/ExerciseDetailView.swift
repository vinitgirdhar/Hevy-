import SwiftUI

public struct ExerciseDetailView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router

    public let exerciseId: String
    public let initialPane: ExercisePane
    public let palette: AppPalette

    @State private var pane: ExercisePane = .sets
    @State private var newestFirst: Bool = true
    @State private var tipDismissed: Bool = UserDefaults.standard.bool(forKey: "hevy-tip-repeat")
    @State private var initialized: Bool = false

    private var exercise: Exercise? {
        store.exerciseMap[exerciseId]
    }

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            if let ex = exercise {
                let unit = store.weightUnit
                let logged = HistoryEngine.loggedSets(store.allSessionsWithActive, exerciseId: ex.id)
                let dayGroups = HistoryEngine.groupByDay(logged)
                let orderedDays = newestFirst ? Array(dayGroups.reversed()) : dayGroups

                VStack(spacing: 0) {
                    // 4 Pane Pill Bar (matching screenshot 06-exercise.png)
                    HStack(spacing: 7.2) {
                        paneButton(.sets, icon: "dumbbell.fill", label: "Sets")
                        paneButton(.chart, icon: "chart.xyaxis.line", label: "Chart")
                        paneButton(.muscles, icon: "figure.stand", label: "Muscles")
                        paneButton(.records, icon: "trophy.fill", label: "Records")
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 9)

                    switch pane {
                    case .sets:
                        setsPane(ex: ex, logged: logged, days: orderedDays, unit: unit)
                    case .chart:
                        chartPane(ex: ex, days: dayGroups, unit: unit)
                    case .muscles:
                        musclesPane(ex: ex)
                    case .records:
                        recordsPane(ex: ex, logged: logged, days: dayGroups, unit: unit)
                    }
                }
                // Docked FAB as a bottom inset so content scrolls clear of it
                .safeAreaInset(edge: .bottom) {
                HStack(spacing: 12.6) {
                    Button {
                        Haptics.tap()
                        router.present(.recordSet(exerciseId: ex.id))
                    } label: {
                        Image(systemName: "plus")
                            .font(.system(size: 25.2, weight: .bold))
                            .foregroundStyle(palette.onAccent)
                            .frame(width: 57.6, height: 57.6)
                            .background(Circle().fill(palette.accentColor))
                            .shadow(color: palette.accentColor.opacity(0.35), radius: 14, y: 6)
                    }
                    .buttonStyle(.hevyPress)

                    Button {
                        repeatLastSet(ex: ex, logged: logged, unit: unit)
                    } label: {
                        Image(systemName: "square.3.layers.3d")
                            .font(.system(size: 18, weight: .semibold))
                            .foregroundStyle(palette.text)
                            .frame(width: 43.2, height: 43.2)
                            .hevySolid(palette, in: .circle)
                    }
                    .buttonStyle(.hevyPress)
                }
                .padding(.bottom, 16.2)
                }
                .navigationTitle(ex.name)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItemGroup(placement: .topBarTrailing) {
                        Button {
                            Haptics.tick()
                            withAnimation { newestFirst.toggle() }
                        } label: {
                            Image(systemName: "line.3.horizontal.decrease")
                                .rotationEffect(.degrees(newestFirst ? 0 : 180))
                        }

                        Menu {
                            Button {
                                router.push(.editSet(exerciseId: ex.id, sessionId: nil, setId: nil))
                            } label: {
                                Label("Log a set", systemImage: "plus.circle")
                            }
                            Button {
                                UserDefaults.standard.set(false, forKey: "hevy-tip-repeat")
                                tipDismissed = false
                            } label: {
                                Label("Show swipe tip", systemImage: "hand.point.right")
                            }
                            if ex.isCustom {
                                Divider()
                                Button(role: .destructive) {
                                    store.confirm("Delete \"\(ex.name)\"? It is also removed from your workouts.", okTitle: "Delete", destructive: true) {
                                        store.deleteExercise(ex.id)
                                        router.pop()
                                    }
                                } label: {
                                    Label("Delete exercise", systemImage: "trash")
                                }
                            }
                        } label: {
                            Image(systemName: "ellipsis")
                        }
                    }
                }
            } else {
                Text("Exercise not found")
                    .foregroundStyle(palette.text2)
            }
        }
        .onAppear {
            guard !initialized else { return }
            initialized = true
            pane = initialPane
        }
    }

    private func paneButton(_ target: ExercisePane, icon: String, label: String) -> some View {
        let active = pane == target
        return Button {
            Haptics.tick()
            withAnimation(.spring(duration: 0.3)) { pane = target }
        } label: {
            HStack(spacing: 5.4) {
                Image(systemName: icon)
                    .font(.system(size: 14.4, weight: .semibold))
                if active {
                    Text(label)
                        .font(.system(size: 13.5, weight: .bold))
                }
            }
            .foregroundStyle(active ? (palette.isDark ? .black : .white) : palette.text)
            .frame(maxWidth: active ? .infinity : nil)
            .padding(.horizontal, active ? 16 : 15)
            .frame(height: 39.6)
            .background(Capsule().fill(active ? palette.text : palette.surface))
        }
        .buttonStyle(.hevyPress)
    }

    @ViewBuilder
    private func setsPane(ex: Exercise, logged: [LoggedSet], days: [DayGroup], unit: WeightUnit) -> some View {
        if logged.isEmpty {
            ScrollView {
                EmptySetsView(title: "Log Your First Set", subtitle: "After you complete it, tap +.", palette: palette)
                summaryFooter(ex)
            }
        } else {
            List {
                if !tipDismissed {
                    Section {
                        HStack(spacing: 10.8) {
                            Image(systemName: "hand.wave.fill")
                                .font(.system(size: 18))
                                .foregroundStyle(TileColor.orange)
                            VStack(alignment: .leading, spacing: 1.8) {
                                Text("Repeat Sets Instantly")
                                    .font(.system(size: 13.5, weight: .bold))
                                    .foregroundStyle(palette.text)
                                Text("Swipe right to record the same set again.")
                                    .font(.system(size: 11.7))
                                    .foregroundStyle(palette.text2)
                            }
                            Spacer()
                            Button {
                                UserDefaults.standard.set(true, forKey: "hevy-tip-repeat")
                                withAnimation { tipDismissed = true }
                            } label: {
                                Image(systemName: "xmark")
                                    .font(.system(size: 11.7, weight: .bold))
                                    .foregroundStyle(palette.text2)
                            }
                            .buttonStyle(.hevyPress)
                        }
                        .padding(.vertical, 3.6)
                        .listRowBackground(palette.surface)
                    }
                }

                ForEach(days) { group in
                    Section {
                        ForEach(Array(group.sets.enumerated()), id: \.element.id) { idx, item in
                            let prevT = idx > 0 ? group.sets[idx - 1].t : nil
                            let gapMs = prevT.map { item.t - $0 }
                            let showRestPill = gapMs != nil && gapMs! > 0 && gapMs! <= 30 * 60_000

                            Button {
                                Haptics.tap()
                                router.push(.editSet(exerciseId: ex.id, sessionId: item.sessionId, setId: item.set.id))
                            } label: {
                                HStack(spacing: 9) {
                                    Text("\(idx + 1)")
                                        .font(.system(size: 11.7, weight: .bold).monospacedDigit())
                                        .foregroundStyle(palette.text3)
                                        .frame(width: 18, alignment: .leading)

                                    if showRestPill, let gapMs {
                                        Text("+ \(UnitFormat.fmtClock(gapMs))")
                                            .font(.system(size: 10.8, weight: .semibold).monospacedDigit())
                                            .foregroundStyle(palette.text2)
                                            .padding(.horizontal, 9)
                                            .padding(.vertical, 3.6)
                                            .background(Capsule().strokeBorder(palette.sep, lineWidth: 1))
                                    } else {
                                        Text(UnitFormat.fmtTime(item.t))
                                            .font(.system(size: 12.6, weight: .medium))
                                            .foregroundStyle(palette.text2)
                                    }

                                    if item.pr {
                                        Image(systemName: "trophy.fill")
                                            .font(.system(size: 10.8))
                                            .foregroundStyle(palette.gold)
                                    }
                                    if item.set.isWarmup {
                                        tagBadge("W", color: palette.warn)
                                    } else if item.set.tag == .drop {
                                        tagBadge("Drop", color: palette.dropTag)
                                    } else if item.set.tag == .failure {
                                        tagBadge("Fail", color: palette.bad)
                                    }

                                    Spacer()

                                    if item.set.reps > 0 {
                                        HStack(alignment: .firstTextBaseline, spacing: 2.7) {
                                            Text("\(item.set.reps)")
                                                .font(.system(size: 17.1, weight: .bold).monospacedDigit())
                                                .foregroundStyle(palette.accentText)
                                            Text("rep")
                                                .font(.system(size: 10.8))
                                                .foregroundStyle(palette.accentText.opacity(0.8))
                                        }
                                    } else if let eff = item.set.effort {
                                        Text("\(eff)/5")
                                            .font(.system(size: 14.4, weight: .bold).monospacedDigit())
                                            .foregroundStyle(palette.accentText)
                                    }

                                    HStack(alignment: .firstTextBaseline, spacing: 2.7) {
                                        Text(UnitFormat.fmtNum(UnitFormat.toShown(item.set.weight, unit: unit)))
                                            .font(.system(size: 17.1, weight: .bold).monospacedDigit())
                                            .foregroundStyle(palette.accentText)
                                        Text(unit.rawValue)
                                            .font(.system(size: 10.8))
                                            .foregroundStyle(palette.accentText.opacity(0.8))
                                    }
                                    .frame(minWidth: 66.6, alignment: .trailing)

                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 9.9, weight: .semibold))
                                        .foregroundStyle(palette.text3)
                                }
                                .padding(.vertical, 3.6)
                            }
                            .listRowBackground(palette.surface)
                            .listRowSeparatorTint(palette.sep)
                            .swipeActions(edge: .leading, allowsFullSwipe: true) {
                                Button {
                                    store.logSet(exerciseId: ex.id, weight: item.set.weight, reps: item.set.reps, effort: item.set.effort)
                                    Haptics.success()
                                    store.showToast("Logged \(UnitFormat.fmtSet(item.set, unit: unit))")
                                } label: {
                                    Label("Repeat", systemImage: "repeat")
                                }
                                .tint(TileColor.green)
                            }
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button(role: .destructive) {
                                    let before = store.sessions.first(where: { $0.id == item.sessionId })
                                    Haptics.tap()
                                    store.deleteSet(sessionId: item.sessionId, setId: item.set.id)
                                    if let before {
                                        store.showToast("Set deleted", actionLabel: "Undo") {
                                            store.deleteSession(before.id)
                                            store.restoreSession(before)
                                        }
                                    } else {
                                        store.showToast("Set deleted")
                                    }
                                } label: {
                                    Label("Delete", systemImage: "trash.fill")
                                }
                            }
                        }
                    } header: {
                        HStack {
                            Text(UnitFormat.fmtDate(group.day, style: .shortWithYear))
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.text2)
                                .textCase(nil)
                            Spacer()
                            if group.volumePR {
                                HStack(spacing: 3.6) {
                                    Image(systemName: "trophy.fill")
                                        .font(.system(size: 9.9))
                                    Text("Volume")
                                        .font(.system(size: 10.8, weight: .bold))
                                }
                                .foregroundStyle(.black)
                                .padding(.horizontal, 9)
                                .padding(.vertical, 3.6)
                                .background(Capsule().fill(palette.gold))
                            }
                        }
                    }
                }

                Section {
                    summaryFooter(ex)
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                }
            }
            .listStyle(.insetGrouped)
            .environment(\.defaultMinListRowHeight, HevyMetrics.rowMinHeight)
            .scrollContentBackground(.hidden)
            .contentMargins(.bottom, 16, for: .scrollContent)
        }
    }

    private func chartPane(ex: Exercise, days: [DayGroup], unit: WeightUnit) -> some View {
        ScrollView {
            VStack(spacing: 14.4) {
                ExerciseMediaView(exerciseId: ex.id, palette: palette)
                ExerciseProgressCardView(days: days, unit: unit, palette: palette)
                summaryFooter(ex)
            }
            .padding(16)
            .padding(.bottom, 16)
        }
    }

    private func musclesPane(ex: Exercise) -> some View {
        let now = UnitFormat.nowMs()
        let statuses = RecoveryEngine.analyzeMuscles(
            sessions: store.allSessionsWithActive,
            exercises: store.exerciseMap,
            at: now,
            profile: RecoveryProfile.from(store.profile)
        )
        let byId = Dictionary(uniqueKeysWithValues: statuses.map { ($0.id, $0) })
        let cal = RecoveryEngine.calibration(store.sessions)

        return ScrollView {
            VStack(alignment: .leading, spacing: 10.8) {
                ForEach(ex.primary) { m in
                    muscleCard(m, role: "Primary", status: byId[m], calibrated: cal.calibrated, now: now)
                }
                ForEach(ex.secondary) { m in
                    muscleCard(m, role: "Secondary · half load", status: byId[m], calibrated: cal.calibrated, now: now)
                }
                summaryFooter(ex)
            }
            .padding(16)
            .padding(.bottom, 16)
        }
    }

    private func muscleCard(_ m: MuscleId, role: String, status: MuscleStatus?, calibrated: Bool, now: Double) -> some View {
        let pct = status?.pct ?? 100
        let col = calibrated ? BodyColors.freshColor(pct) : palette.text3
        return Button {
            Haptics.tap()
            router.present(.muscle(id: m, at: now))
        } label: {
            HStack(spacing: 10.8) {
                MiniBodyThumb(muscle: m, color: calibrated ? col : palette.accentColor, model: store.profile.bodyModel, palette: palette)
                VStack(alignment: .leading, spacing: 2.7) {
                    Text(MuscleCatalog.profile(m).name)
                        .font(.system(size: 15.3, weight: .bold))
                        .foregroundStyle(palette.text)
                    Text(calibrated ? "\(role) · \(pct)% fresh" : role)
                        .font(.system(size: 11.7))
                        .foregroundStyle(palette.text2)
                }
                Spacer()
                Bars5View(pct: pct, color: col, isFresh: !calibrated || status?.state == .fresh, palette: palette)
            }
            .hevyCard(palette, cornerRadius: 18, padding: 14)
        }
        .buttonStyle(.hevyPress)
    }

    private func recordsPane(ex: Exercise, logged: [LoggedSet], days: [DayGroup], unit: WeightUnit) -> some View {
        let working = logged.filter { !$0.set.isWarmup }
        let bestE1RM = working.max { RecapEngine.setE1rm($0.set) < RecapEngine.setE1rm($1.set) }
        let heaviest = working.max { BodyweightMath.load($0.set) < BodyweightMath.load($1.set) }
        let mostReps = working.max { $0.set.reps < $1.set.reps }
        let bestSetVol = working.max { BodyweightMath.load($0.set) * Double($0.set.reps) < BodyweightMath.load($1.set) * Double($1.set.reps) }
        let bestDayVol = days.max { $0.volume < $1.volume }

        return ScrollView {
            VStack(spacing: 14.4) {
                if working.isEmpty {
                    Text("No working sets logged yet.")
                        .font(.system(size: 13.5))
                        .foregroundStyle(palette.text2)
                        .padding(.top, 43.2)
                } else {
                    VStack(spacing: 0) {
                        if let r = bestE1RM, RecapEngine.setE1rm(r.set) > 0 {
                            recordRow("Estimated 1RM", value: UnitFormat.fmtWeight(RecapEngine.setE1rm(r.set), unit: unit), date: r.t)
                            Divider().overlay(palette.sep)
                        }
                        if let r = heaviest, BodyweightMath.load(r.set) > 0 {
                            recordRow("Heaviest weight", value: UnitFormat.fmtWeight(BodyweightMath.load(r.set), unit: unit), date: r.t)
                            Divider().overlay(palette.sep)
                        }
                        if let r = mostReps, r.set.reps > 0 {
                            recordRow("Most reps", value: "\(r.set.reps) reps", date: r.t)
                            Divider().overlay(palette.sep)
                        }
                        if let r = bestSetVol, BodyweightMath.load(r.set) * Double(r.set.reps) > 0 {
                            recordRow("Best set volume", value: UnitFormat.fmtVolume(BodyweightMath.load(r.set) * Double(r.set.reps), unit: unit), date: r.t)
                            Divider().overlay(palette.sep)
                        }
                        if let d = bestDayVol, d.volume > 0 {
                            recordRow("Best day volume", value: UnitFormat.fmtVolume(d.volume, unit: unit), date: d.day)
                        }
                    }
                    .hevyGroup(palette)

                    Text("\(UnitFormat.plural(working.count, "working set")) · \(UnitFormat.plural(days.count, "day")) logged")
                        .font(.system(size: 11.7))
                        .foregroundStyle(palette.text2)
                }
                summaryFooter(ex)
            }
            .padding(16)
            .padding(.bottom, 16)
        }
    }

    private func recordRow(_ title: String, value: String, date: Double) -> some View {
        HStack(spacing: 10.8) {
            Image(systemName: "trophy.fill")
                .font(.system(size: 14.4))
                .foregroundStyle(palette.gold)
                .frame(width: 25.2)
            VStack(alignment: .leading, spacing: 1.8) {
                Text(title)
                    .font(.system(size: 13.5, weight: .semibold))
                    .foregroundStyle(palette.text)
                Text(UnitFormat.fmtDate(date, style: .shortWithYear))
                    .font(.system(size: 10.8))
                    .foregroundStyle(palette.text2)
            }
            Spacer()
            Text(value)
                .font(.system(size: 15.3, weight: .bold).monospacedDigit())
                .foregroundStyle(palette.accentText)
        }
        .padding(12.6)
    }

    private func tagBadge(_ text: String, color: Color) -> some View {
        Text(text)
            .font(.system(size: 9.9, weight: .bold))
            .foregroundStyle(color)
            .padding(.horizontal, 5.4)
            .padding(.vertical, 1.8)
            .background(Capsule().fill(color.opacity(0.16)))
    }

    private func summaryFooter(_ ex: Exercise) -> some View {
        Text(ex.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", ") + " · " + ex.equipment.label)
            .font(.system(size: 11.7))
            .foregroundStyle(palette.text3)
            .frame(maxWidth: .infinity, alignment: .center)
            .padding(.top, 7.2)
    }

    private func repeatLastSet(ex: Exercise, logged: [LoggedSet], unit: WeightUnit) {
        guard let last = logged.last else {
            store.showToast("Log a set first")
            return
        }
        store.logSet(exerciseId: ex.id, weight: last.set.weight, reps: last.set.reps, effort: last.set.effort)
        Haptics.success()
        store.showToast("Logged \(UnitFormat.fmtSet(last.set, unit: unit))")
    }
}
