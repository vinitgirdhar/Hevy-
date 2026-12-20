import SwiftUI

public struct RoutineDetailView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let routineId: String
    public let palette: AppPalette

    @State private var editMode: EditMode = .inactive

    private var routine: Routine? {
        store.routines.first(where: { $0.id == routineId })
    }

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            if let routine {
                let cal = RecoveryEngine.calibration(store.sessions)
                let now = UnitFormat.nowMs()
                let statuses = RecoveryEngine.analyzeMuscles(
                    sessions: store.allSessionsWithActive,
                    exercises: store.exerciseMap,
                    at: now,
                    profile: RecoveryProfile.from(store.profile)
                )
                let statusMap = Dictionary(uniqueKeysWithValues: statuses.map { ($0.id, $0) })
                let targetMuscles: [MuscleId] = {
                    var seen = Set<MuscleId>()
                    var out: [MuscleId] = []
                    for re in routine.exercises {
                        if let ex = store.exerciseMap[re.exerciseId] {
                            for m in ex.primary where !seen.contains(m) {
                                seen.insert(m)
                                out.append(m)
                            }
                        }
                    }
                    return out
                }()
                let totalSets = routine.exercises.reduce(0) { $0 + $1.sets }
                let estMin = max(10, Int((Double(totalSets) * 2.5).rounded()))

                VStack(spacing: 0) {
                    List {
                        // Muscle readiness card
                        if !targetMuscles.isEmpty {
                            Section {
                                VStack(alignment: .leading, spacing: 10.8) {
                                    HStack {
                                        Text("Muscle readiness")
                                            .font(.system(size: 14.4, weight: .bold))
                                            .foregroundStyle(palette.text)
                                        Spacer()
                                        Text(cal.calibrated ? "recovered" : "calibrating · \(cal.done)/\(cal.needed)")
                                            .font(.system(size: 11.7, weight: .medium))
                                            .foregroundStyle(palette.text2)
                                    }

                                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 12.6), GridItem(.flexible(), spacing: 12.6)], spacing: 10.8) {
                                        ForEach(targetMuscles) { m in
                                            let st = statusMap[m]
                                            let pct = st?.pct ?? 100
                                            let col = cal.calibrated ? BodyColors.freshColor(pct) : palette.text3
                                            Button {
                                                Haptics.tap()
                                                router.present(.muscle(id: m, at: now))
                                            } label: {
                                                VStack(alignment: .leading, spacing: 5.4) {
                                                    HStack {
                                                        Text(MuscleCatalog.profile(m).name)
                                                            .font(.system(size: 12.6, weight: .medium))
                                                            .foregroundStyle(palette.text2)
                                                            .lineLimit(1)
                                                        Spacer()
                                                        Text(cal.calibrated ? "\(pct)%" : "—")
                                                            .font(.system(size: 12.6, weight: .bold).monospacedDigit())
                                                            .foregroundStyle(col)
                                                    }
                                                    GeometryReader { geo in
                                                        ZStack(alignment: .leading) {
                                                            Capsule().fill(palette.surface3)
                                                            Capsule()
                                                                .fill(col)
                                                                .frame(width: cal.calibrated ? geo.size.width * CGFloat(pct) / 100.0 : 0)
                                                        }
                                                    }
                                                    .frame(height: 4.5)
                                                }
                                            }
                                            .buttonStyle(.hevyPress)
                                        }
                                    }
                                }
                                .padding(.vertical, 5.4)
                                .listRowBackground(palette.surface)
                            }
                        }

                        // Exercises list
                        Section {
                            if routine.exercises.isEmpty {
                                VStack(spacing: 5.4) {
                                    Text("No exercises")
                                        .font(.system(size: 15.3, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                    Text("Search below to add some.")
                                        .font(.system(size: 12.6))
                                        .foregroundStyle(palette.text2)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 25.2)
                                .listRowBackground(palette.surface)
                            } else {
                                ForEach(Array(routine.exercises.enumerated()), id: \.element.exerciseId) { _, re in
                                    if let ex = store.exerciseMap[re.exerciseId] {
                                        let lastDone = lastLoggedDate(for: ex.id)
                                        Button {
                                            Haptics.tap()
                                            router.push(.exercise(id: ex.id, pane: .sets))
                                        } label: {
                                            HStack(spacing: 10.8) {
                                                ExerciseAnatomyThumb(exercise: ex, model: store.profile.bodyModel, palette: palette, size: CGSize(width: 48, height: 56))
                                                VStack(alignment: .leading, spacing: 2.7) {
                                                    Text(ex.name)
                                                        .font(.system(size: 15.3, weight: .semibold))
                                                        .foregroundStyle(palette.text)
                                                        .lineLimit(1)
                                                    Text(lastDone.map { "\(UnitFormat.fmtDate($0, style: .slashShort)) · \(re.sets) × \(re.reps)" } ?? "\(re.sets) × \(re.reps) · not done yet")
                                                        .font(.system(size: 11.7))
                                                        .foregroundStyle(palette.text2)
                                                }
                                                Spacer()
                                                Image(systemName: "chevron.right")
                                                    .font(.system(size: 11.7, weight: .semibold))
                                                    .foregroundStyle(palette.text3)
                                            }
                                            .padding(.vertical, 1.8)
                                        }
                                        .listRowBackground(palette.surface)
                                        .listRowSeparatorTint(palette.sep)
                                        .swipeActions(edge: .leading, allowsFullSwipe: true) {
                                            Button {
                                                Haptics.tap()
                                                router.present(.recordSet(exerciseId: ex.id))
                                            } label: {
                                                Label("Record", systemImage: "plus")
                                            }
                                            .tint(TileColor.green)
                                        }
                                        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                            Button(role: .destructive) {
                                                removeExercise(ex, from: routine)
                                            } label: {
                                                Label("Remove", systemImage: "trash.fill")
                                            }
                                        }
                                    }
                                }
                                .onMove { source, dest in
                                    var updated = routine
                                    updated.exercises.move(fromOffsets: source, toOffset: dest)
                                    Haptics.tick()
                                    store.saveRoutine(updated)
                                }
                            }
                        }
                    }
                    .listStyle(.insetGrouped)
                    .environment(\.defaultMinListRowHeight, HevyMetrics.rowMinHeight)
                    .scrollContentBackground(.hidden)
                    .environment(\.editMode, $editMode)

                    // Bottom Liquid Glass Dock (matching screenshot 05-workout.png)
                    VStack(spacing: 9) {
                        GlassEffectContainer(spacing: 9) {
                            HStack(spacing: 9) {
                                Button {
                                    Haptics.tap()
                                    router.present(.routineEdit(id: routine.id))
                                } label: {
                                    Image(systemName: "square.and.pencil")
                                        .font(.system(size: 16.2, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                        .frame(width: 41.4, height: 41.4)
                                        .hevySolid(palette, in: .circle)
                                }
                                .buttonStyle(.hevyPress)

                                Button {
                                    Haptics.tap()
                                    openExercisePicker(for: routine)
                                } label: {
                                    HStack(spacing: 7.2) {
                                        Image(systemName: "magnifyingglass")
                                            .foregroundStyle(palette.text2)
                                        Text("Search or add exercises")
                                            .font(.system(size: 13.5, weight: .medium))
                                            .foregroundStyle(palette.text2)
                                        Spacer()
                                    }
                                    .padding(.horizontal, 16)
                                    .frame(height: 41.4)
                                    .hevySolid(palette, in: .capsule)
                                }
                                .buttonStyle(.hevyPress)

                                Button {
                                    duplicateRoutine(routine)
                                } label: {
                                    Image(systemName: "plus.square.on.square")
                                        .font(.system(size: 16.2, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                        .frame(width: 41.4, height: 41.4)
                                        .hevySolid(palette, in: .circle)
                                }
                                .buttonStyle(.hevyPress)
                            }
                        }

                        HStack(spacing: 12.6) {
                            VStack(alignment: .leading, spacing: 1.8) {
                                Text(UnitFormat.plural(routine.exercises.count, "exercise"))
                                    .font(.system(size: 14.4, weight: .bold))
                                    .foregroundStyle(palette.text)
                                Text("\(UnitFormat.plural(totalSets, "set")) · ~\(estMin) min")
                                    .font(.system(size: 11.7))
                                    .foregroundStyle(palette.text2)
                            }
                            Spacer()
                            Button {
                                router.startRoutineFlow(routineId: routine.id, store: store)
                            } label: {
                                HStack(spacing: 5.4) {
                                    Image(systemName: "play.fill")
                                        .font(.system(size: 12.6, weight: .bold))
                                    Text("Start")
                                        .font(.system(size: 15.3, weight: .bold))
                                }
                                .foregroundStyle(palette.onAccent)
                                .padding(.horizontal, 23.4)
                                .frame(height: 43.2)
                                .background(Capsule().fill(palette.accentColor))
                            }
                            .buttonStyle(.hevyPress)
                        }
                        .padding(.leading, 16.2)
                        .padding(.trailing, 7.2)
                        .padding(.vertical, 7.2)
                        .hevyFloatingGlass(palette, in: .capsule)
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10.8)
                    .padding(.top, 5.4)
                }
                .navigationTitle(routine.name)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItemGroup(placement: .topBarTrailing) {
                        Button {
                            Haptics.tap()
                            router.present(.share(.routine(id: routine.id)))
                        } label: {
                            Image(systemName: "square.and.arrow.up")
                        }

                        Menu {
                            Button {
                                router.present(.routineEdit(id: routine.id))
                            } label: {
                                Label("Edit sets and reps", systemImage: "slider.horizontal.3")
                            }
                            Button {
                                withAnimation { editMode = editMode == .active ? .inactive : .active }
                            } label: {
                                Label(editMode == .active ? "Done reordering" : "Reorder exercises", systemImage: "arrow.up.arrow.down")
                            }
                            Button {
                                duplicateRoutine(routine)
                            } label: {
                                Label("Duplicate", systemImage: "plus.square.on.square")
                            }
                            Divider()
                            Button(role: .destructive) {
                                store.confirm("Delete \"\(routine.name)\"? Past sessions are kept.", okTitle: "Delete", destructive: true) {
                                    store.deleteRoutine(routine.id)
                                    router.pop()
                                }
                            } label: {
                                Label("Delete workout", systemImage: "trash")
                            }
                        } label: {
                            Image(systemName: "ellipsis")
                        }
                    }
                }
            } else {
                Text("Workout not found")
                    .foregroundStyle(palette.text2)
            }
        }
    }

    private func lastLoggedDate(for exerciseId: String) -> Double? {
        HistoryEngine.loggedSets(store.sessions, exerciseId: exerciseId).last?.t
    }

    private func removeExercise(_ ex: Exercise, from r: Routine) {
        let before = r
        var updated = r
        updated.exercises.removeAll { $0.exerciseId == ex.id }
        Haptics.tap()
        store.saveRoutine(updated)
        store.showToast("Removed \(ex.name)", actionLabel: "Undo") {
            store.saveRoutine(before)
        }
    }

    private func openExercisePicker(for r: Routine) {
        router.present(.picker(PickerRequest(title: "Add Exercises", suggest: [], single: false) { ids in
            var updated = r
            let existing = Set(updated.exercises.map(\.exerciseId))
            for id in ids where !existing.contains(id) {
                updated.exercises.append(RoutineExercise(exerciseId: id, sets: 3, reps: 10))
            }
            store.saveRoutine(updated)
        }))
    }

    private func duplicateRoutine(_ r: Routine) {
        let existingNames = Set(store.routines.map { $0.name.lowercased() })
        var n = 2
        var candidate = "\(r.name) \(n)"
        while existingNames.contains(candidate.lowercased()) {
            n += 1
            candidate = "\(r.name) \(n)"
        }
        let copy = Routine(id: UnitFormat.uid(), name: candidate, color: r.color, icon: r.icon, exercises: r.exercises)
        Haptics.tap()
        store.saveRoutine(copy)
        store.showToast("Workout duplicated")
    }
}
