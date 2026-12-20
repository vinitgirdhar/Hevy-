import SwiftUI

public struct ExercisesListView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let library: Bool
    public let palette: AppPalette

    @State private var query: String = ""

    public var body: some View {
        let mineIds = store.myExerciseIds
        let typed = query.trimmingCharacters(in: .whitespacesAndNewlines)

        let baseList: [Exercise] = library
            ? store.exercises
            : store.exercises.filter { mineIds.contains($0.id) }

        let mainMatches = SearchEngine.searchExercises(query: typed, in: baseList)
        let libraryMatches: [Exercise] = {
            guard !library, !typed.isEmpty else { return [] }
            let other = store.exercises.filter { !mineIds.contains($0.id) }
            return Array(SearchEngine.searchExercises(query: typed, in: other).prefix(25))
        }()
        let exactExists = !typed.isEmpty && store.exercises.contains { $0.name.lowercased() == typed.lowercased() }

        ZStack {
            BackdropBackgroundView(palette: palette)

            List {
                if !library && typed.isEmpty && mainMatches.isEmpty {
                    Section {
                        VStack(spacing: 7.2) {
                            Text("No exercises yet")
                                .font(.system(size: 16.2, weight: .bold))
                                .foregroundStyle(palette.text)
                            Text("Exercises you log or add to a workout show up here.")
                                .font(.system(size: 12.6))
                                .foregroundStyle(palette.text2)
                                .multilineTextAlignment(.center)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 25.2)
                        .listRowBackground(palette.surface)
                    }
                } else {
                    Section {
                        ForEach(mainMatches) { ex in
                            exerciseRow(ex)
                        }
                    }
                }

                if !libraryMatches.isEmpty {
                    Section("From the library") {
                        ForEach(libraryMatches) { ex in
                            exerciseRow(ex)
                        }
                    }
                }

                if !typed.isEmpty && !exactExists {
                    Section {
                        Button {
                            quickCreate(name: typed)
                        } label: {
                            HStack(spacing: 10.8) {
                                Image(systemName: "plus.circle.fill")
                                    .font(.system(size: 18))
                                    .foregroundStyle(palette.accentText)
                                VStack(alignment: .leading, spacing: 1.8) {
                                    Text("Add “\(typed)”")
                                        .font(.system(size: 14.4, weight: .semibold))
                                        .foregroundStyle(palette.accentText)
                                    let guess = GuessExerciseEngine.guessExercise(name: typed, library: store.exercises)
                                    if !guess.primary.isEmpty {
                                        Text(guess.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", ") + " · " + guess.equipment.label)
                                            .font(.system(size: 10.8))
                                            .foregroundStyle(palette.text2)
                                    }
                                }
                                Spacer()
                            }
                            .padding(.vertical, 3.6)
                        }
                        .listRowBackground(palette.surface)
                    }
                }

                if !library && typed.isEmpty {
                    Section {
                        Button {
                            Haptics.tap()
                            router.push(.exercises(library: true))
                        } label: {
                            HStack(spacing: 10.8) {
                                SettingsTileIcon(systemName: "books.vertical.fill", color: TileColor.indigo, size: 27)
                                Text("Browse exercise library")
                                    .font(.system(size: 14.4, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                Spacer()
                                Text("\(store.exercises.count)")
                                    .font(.system(size: 13.5, weight: .medium).monospacedDigit())
                                    .foregroundStyle(palette.text2)
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 10.8, weight: .semibold))
                                    .foregroundStyle(palette.text3)
                            }
                            .padding(.vertical, 1.8)
                        }
                        .listRowBackground(palette.surface)
                    }
                }
            }
            .listStyle(.insetGrouped)
            .environment(\.defaultMinListRowHeight, HevyMetrics.rowMinHeight)
            .scrollContentBackground(.hidden)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: library ? "Search the library" : "Search or add")
        }
        .navigationTitle(library ? "Exercise Library" : "My Exercises")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Haptics.tap()
                    router.present(.exerciseNew(initialName: typed.isEmpty ? nil : typed, onCreated: nil))
                } label: {
                    Image(systemName: "plus")
                }
            }
        }
    }

    private func exerciseRow(_ ex: Exercise) -> some View {
        Button {
            Haptics.tap()
            router.push(.exercise(id: ex.id, pane: .sets))
        } label: {
            HStack(spacing: 10.8) {
                ExerciseAnatomyThumb(exercise: ex, model: store.profile.bodyModel, palette: palette, size: CGSize(width: 44, height: 52))
                VStack(alignment: .leading, spacing: 2.7) {
                    Text(ex.name)
                        .font(.system(size: 14.4, weight: .semibold))
                        .foregroundStyle(palette.text)
                    Text(
                        (ex.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", "))
                            + " · " + ex.equipment.label
                    )
                    .font(.system(size: 11.7))
                    .foregroundStyle(palette.text2)
                    .lineLimit(1)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.system(size: 10.8, weight: .semibold))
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
            if ex.isCustom {
                Button(role: .destructive) {
                    Haptics.tap()
                    store.deleteExercise(ex.id)
                    store.showToast("Deleted \(ex.name)", actionLabel: "Undo") {
                        store.saveExercise(ex)
                    }
                } label: {
                    Label("Delete", systemImage: "trash.fill")
                }
            }
        }
    }

    private func quickCreate(name: String) {
        let guess = GuessExerciseEngine.guessExercise(name: name, library: store.exercises)
        let created = Exercise(
            id: UnitFormat.uid(),
            name: name,
            primary: guess.primary,
            secondary: guess.secondary,
            equipment: guess.equipment,
            custom: true
        )
        store.saveExercise(created)
        Haptics.success()
        query = ""
        store.showToast("\(created.name) added")
        router.push(.exercise(id: created.id, pane: .sets))
    }
}
