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
        let routines = store.routines
        ZStack {
            BackdropBackgroundView(palette: palette)

            // Web SetsTab: top bar, "My Workouts", one group (New Workout, New Custom Plan, My Exercises, routines).
            List {
                HevySectionTitle("My Workouts", palette: palette)
                    .hevyListChrome(top: 6)

                Button {
                    Haptics.tap()
                    router.present(.routineEdit(id: nil))
                } label: {
                    HevyRowLabel(palette: palette, icon: "plus", title: "New Workout…", tone: .accent)
                }
                .buttonStyle(.hevyPress)
                .hevyListRow(palette, isFirst: true, isLast: false)

                Button {
                    Haptics.tap()
                    router.present(.planWizard)
                } label: {
                    HevyRowLabel(palette: palette, icon: "wand.and.sparkles", title: "New Custom Plan…", tone: .accent)
                }
                .buttonStyle(.hevyPress)
                .hevyListRow(palette, isFirst: false, isLast: false)

                Button {
                    Haptics.tap()
                    router.push(.exercises(library: false))
                } label: {
                    HevyRowLabel(
                        palette: palette,
                        icon: "books.vertical.fill",
                        tint: TileColor.blue,
                        title: "My Exercises",
                        value: "\(store.myExerciseIds.count)",
                        chevron: true
                    )
                }
                .buttonStyle(.hevyPress)
                .hevyListRow(palette, isFirst: false, isLast: routines.isEmpty)

                ForEach(Array(routines.enumerated()), id: \.element.id) { idx, routine in
                    Button {
                        guard editMode == .inactive else { return }
                        Haptics.tap()
                        router.push(.routine(id: routine.id))
                    } label: {
                        HStack(spacing: HevyMetrics.rowGap) {
                            RoutineGlyphTile(routine: routine)
                                .frame(width: HevyMetrics.iconColumn)
                            Text(routine.name)
                                .font(.system(size: HevyMetrics.rowFont))
                                .foregroundStyle(palette.text)
                                .lineLimit(1)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            Text("\(routine.exercises.count)")
                                .font(.system(size: HevyMetrics.rowFont).monospacedDigit())
                                .foregroundStyle(palette.text2)
                            if editMode == .inactive {
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 14, weight: .semibold))
                                    .foregroundStyle(palette.text3)
                            }
                        }
                        .padding(.horizontal, HevyMetrics.rowPadding)
                        .frame(minHeight: HevyMetrics.rowMinHeight)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.hevyPress)
                    .hevyListRow(palette, isFirst: false, isLast: idx == routines.count - 1)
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
                        .tint(TileColor.red)
                    }
                }
                .onMove { source, dest in
                    Haptics.tick()
                    store.moveRoutines(from: source, to: dest)
                }

                if routines.isEmpty {
                    Text("Create a workout or let a custom plan build your split.")
                        .font(.system(size: 11.7))
                        .foregroundStyle(palette.text2)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                        .hevyListChrome(top: 14.4)
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .environment(\.defaultMinListRowHeight, 0)
            .environment(\.editMode, $editMode)
            .safeAreaInset(edge: .top, spacing: 0) {
                topBar.hevyHeaderBar(palette)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var topBar: some View {
        HStack(spacing: 9) {
            Button {
                Haptics.tap()
                router.present(.settings)
            } label: {
                AvatarCircleView(profile: store.profile, palette: palette, size: HevyMetrics.avatar)
            }
            .buttonStyle(.hevyPress)

            Spacer()

            Button {
                Haptics.tap()
                router.present(.streak)
            } label: {
                HStack(spacing: 5.4) {
                    Image(systemName: "flame")
                        .font(.system(size: 18, weight: .medium))
                        .foregroundStyle(streak.current > 0 ? palette.accentText : palette.text)
                    Text("\(streak.current)")
                        .font(.system(size: 12.6, weight: .bold).monospacedDigit())
                }
            }
            .buttonStyle(HevyHeaderButtonStyle(palette: palette))

            Button {
                Haptics.tap()
                router.present(.aiCoach)
            } label: {
                Image(systemName: "sparkles")
                    .font(.system(size: 18, weight: .medium))
            }
            .buttonStyle(HevyHeaderButtonStyle(palette: palette, circle: true))
            .accessibilityLabel("Send data to AI")

            Button {
                Haptics.tap()
                withAnimation(.spring(duration: 0.3)) {
                    editMode = editMode == .active ? .inactive : .active
                }
            } label: {
                Text(editMode == .active ? "Done" : "Edit")
            }
            .buttonStyle(HevyHeaderButtonStyle(palette: palette))
        }
        .frame(minHeight: 46.8)
        .padding(.bottom, 5.4)
    }

    private func deleteWithUndo(_ r: Routine, index: Int) {
        Haptics.tap()
        store.deleteRoutine(r.id)
        store.showToast("Deleted \(r.name)", actionLabel: "Undo") {
            store.restoreRoutine(r, at: index)
        }
    }
}
