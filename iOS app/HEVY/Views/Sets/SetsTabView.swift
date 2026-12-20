import SwiftUI

public struct SetsTabView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let palette: AppPalette

    @State private var editMode: EditMode = .inactive

    private var streak: StreakInfo {
        StatsEngine.weeklyStreak(store.sessions, goal: store.profile.weeklyGoal, now: UnitFormat.nowMs())
    }

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            List {
                // Header topbar inside scroll area matching screenshot 01-workouts.png
                Section {
                    topBar
                        .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 8, trailing: 16))
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                }

                Section {
                    // Quick Start
                    Button {
                        router.startRoutineFlow(routineId: nil, store: store)
                    } label: {
                        HStack(spacing: 14) {
                            SettingsTileIcon(systemName: "play.fill", color: TileColor.green, size: 32)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Quick Start")
                                    .font(.system(size: 17, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                Text("Empty workout, add exercises as you go")
                                    .font(.system(size: 13))
                                    .foregroundStyle(palette.text2)
                            }
                            Spacer()
                        }
                        .padding(.vertical, 4)
                    }
                    .listRowBackground(palette.surface)
                    .listRowSeparatorTint(palette.sep)

                    // New Workout…
                    Button {
                        Haptics.tap()
                        router.present(.routineEdit(id: nil))
                    } label: {
                        HStack(spacing: 14) {
                            Image(systemName: "plus")
                                .font(.system(size: 18, weight: .bold))
                                .foregroundStyle(palette.accentText)
                                .frame(width: 32)
                            Text("New Workout…")
                                .font(.system(size: 17, weight: .semibold))
                                .foregroundStyle(palette.accentText)
                            Spacer()
                        }
                        .padding(.vertical, 4)
                    }
                    .listRowBackground(palette.surface)
                    .listRowSeparatorTint(palette.sep)

                    // New Custom Plan…
                    Button {
                        Haptics.tap()
                        router.present(.planWizard)
                    } label: {
                        HStack(spacing: 14) {
                            Image(systemName: "wand.and.sparkles")
                                .font(.system(size: 18, weight: .semibold))
                                .foregroundStyle(palette.accentText)
                                .frame(width: 32)
                            Text("New Custom Plan…")
                                .font(.system(size: 17, weight: .semibold))
                                .foregroundStyle(palette.accentText)
                            Spacer()
                        }
                        .padding(.vertical, 4)
                    }
                    .listRowBackground(palette.surface)
                    .listRowSeparatorTint(palette.sep)

                    // My Exercises
                    Button {
                        Haptics.tap()
                        router.push(.exercises(library: false))
                    } label: {
                        HStack(spacing: 14) {
                            SettingsTileIcon(systemName: "books.vertical.fill", color: TileColor.blue, size: 32)
                            Text("My Exercises")
                                .font(.system(size: 17, weight: .medium))
                                .foregroundStyle(palette.text)
                            Spacer()
                            Text("\(store.myExerciseIds.count)")
                                .font(.system(size: 16, weight: .medium).monospacedDigit())
                                .foregroundStyle(palette.text2)
                            Image(systemName: "chevron.right")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(palette.text3)
                        }
                        .padding(.vertical, 4)
                    }
                    .listRowBackground(palette.surface)
                    .listRowSeparatorTint(palette.sep)

                    // User Routines
                    ForEach(Array(store.routines.enumerated()), id: \.element.id) { idx, routine in
                        Button {
                            guard editMode == .inactive else { return }
                            Haptics.tap()
                            router.push(.routine(id: routine.id))
                        } label: {
                            HStack(spacing: 14) {
                                RoutineGlyphTile(routine: routine, size: 32)
                                Text(routine.name)
                                    .font(.system(size: 17, weight: .medium))
                                    .foregroundStyle(palette.text)
                                    .lineLimit(1)
                                Spacer()
                                Text("\(routine.exercises.count)")
                                    .font(.system(size: 16, weight: .medium).monospacedDigit())
                                    .foregroundStyle(palette.text2)
                                if editMode == .inactive {
                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 13, weight: .semibold))
                                        .foregroundStyle(palette.text3)
                                }
                            }
                            .padding(.vertical, 4)
                        }
                        .listRowBackground(palette.surface)
                        .listRowSeparatorTint(palette.sep)
                        .swipeActions(edge: .leading, allowsFullSwipe: true) {
                            Button {
                                router.startRoutineFlow(routineId: routine.id, store: store)
                            } label: {
                                Label("Start", systemImage: "play.fill")
                            }
                            .tint(TileColor.green)
                        }
                        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                            Button(role: .destructive) {
                                deleteWithUndo(routine, index: idx)
                            } label: {
                                Label("Delete", systemImage: "trash.fill")
                            }
                        }
                    }
                    .onMove { source, dest in
                        Haptics.tick()
                        store.moveRoutines(from: source, to: dest)
                    }
                    .onDelete { offsets in
                        for idx in offsets.sorted(by: >) where store.routines.indices.contains(idx) {
                            deleteWithUndo(store.routines[idx], index: idx)
                        }
                    }
                } header: {
                    Text("My Workouts")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(palette.text2)
                        .textCase(nil)
                } footer: {
                    if store.routines.isEmpty {
                        Text("Create a workout or let a custom plan build your split.")
                            .font(.system(size: 14))
                            .foregroundStyle(palette.text2)
                            .frame(maxWidth: .infinity, alignment: .center)
                            .padding(.top, 12)
                    }
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .environment(\.editMode, $editMode)
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var topBar: some View {
        HStack(spacing: 10) {
            Button {
                Haptics.tap()
                router.present(.settings)
            } label: {
                AvatarCircleView(profile: store.profile, palette: palette, size: 44)
            }
            .buttonStyle(.plain)

            Spacer()

            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    Button {
                        Haptics.tap()
                        router.present(.streak)
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "flame.fill")
                                .font(.system(size: 15, weight: .bold))
                                .foregroundStyle(streak.current > 0 ? palette.accentText : palette.text2)
                            Text("\(streak.current)")
                                .font(.system(size: 15, weight: .bold).monospacedDigit())
                                .foregroundStyle(palette.text)
                        }
                        .padding(.horizontal, 14)
                        .frame(height: 40)
                        .glassEffect(.regular.interactive(), in: .capsule)
                    }
                    .buttonStyle(.plain)

                    Button {
                        Haptics.tap()
                        router.present(.aiCoach)
                    } label: {
                        Image(systemName: "sparkles")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(palette.text)
                            .frame(width: 40, height: 40)
                            .glassEffect(.regular.interactive(), in: .circle)
                    }
                    .buttonStyle(.plain)

                    Button {
                        Haptics.tap()
                        withAnimation(.spring(duration: 0.3)) {
                            editMode = editMode == .active ? .inactive : .active
                        }
                    } label: {
                        Text(editMode == .active ? "Done" : "Edit")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(editMode == .active ? palette.accentText : palette.text)
                            .padding(.horizontal, 14)
                            .frame(height: 40)
                            .glassEffect(.regular.interactive(), in: .capsule)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private func deleteWithUndo(_ r: Routine, index: Int) {
        Haptics.tap()
        store.deleteRoutine(r.id)
        store.showToast("Deleted \(r.name)", actionLabel: "Undo") {
            store.restoreRoutine(r, at: index)
        }
    }
}
