import SwiftUI

public struct ExercisePickerView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss

    public let request: PickerRequest
    public let palette: AppPalette

    public enum SourceFilter: String { case all, mine }

    @State private var source: SourceFilter = .all
    @State private var query: String = ""
    @State private var muscle: MuscleId? = nil
    @State private var picked: [String] = []
    @State private var initialized: Bool = false

    public var body: some View {
        let mineIds = store.myExerciseIds
        let typed = query.trimmingCharacters(in: .whitespacesAndNewlines)

        let base: [Exercise] = {
            var list = source == .mine ? store.exercises.filter { mineIds.contains($0.id) } : store.exercises
            if let muscle {
                list = list.filter { $0.primary.contains(muscle) || $0.secondary.contains(muscle) }
            }
            return SearchEngine.searchExercises(query: typed, in: list)
        }()
        let exactExists = !typed.isEmpty && store.exercises.contains { $0.name.lowercased() == typed.lowercased() }

        NavigationStack {
            ZStack(alignment: .bottom) {
                BackdropBackgroundView(palette: palette)

                VStack(spacing: 9) {
                    // Source switch
                    SegmentedGlassPicker(
                        options: [(.all, "All"), (.mine, "My Exercises · \(mineIds.count)")],
                        selection: $source,
                        palette: palette
                    )
                    .padding(.horizontal, 16)
                    .padding(.top, 3.6)

                    // Search field
                    HStack(spacing: 7.2) {
                        Image(systemName: "magnifyingglass")
                            .foregroundStyle(palette.text2)
                        TextField("Search exercises", text: $query)
                            .font(.system(size: 14.4))
                            .foregroundStyle(palette.text)
                            .autocorrectionDisabled()
                        if !query.isEmpty {
                            Button { query = "" } label: {
                                Image(systemName: "xmark.circle.fill")
                                    .foregroundStyle(palette.text3)
                            }
                            .buttonStyle(.hevyPress)
                        }
                    }
                    .padding(.horizontal, 12.6)
                    .frame(height: 37.8)
                    .background(RoundedRectangle(cornerRadius: 12.6, style: .continuous).fill(palette.surface2))
                    .padding(.horizontal, 16)

                    // Muscle filter chips
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 7.2) {
                            muscleChip(nil, label: "All")
                            ForEach(MuscleCatalog.orderedIds) { m in
                                muscleChip(m, label: MuscleCatalog.profile(m).name)
                            }
                        }
                        .padding(.horizontal, 16)
                    }

                    // List
                    ScrollView {
                        LazyVStack(spacing: 9) {
                            // Suggested section (e.g. superset partners)
                            if !request.suggest.isEmpty && typed.isEmpty && muscle == nil {
                                VStack(alignment: .leading, spacing: 7.2) {
                                    Text("Suggested")
                                        .font(.system(size: 12.6, weight: .bold))
                                        .foregroundStyle(palette.accentText)
                                        .padding(.horizontal, 3.6)

                                    VStack(spacing: 0) {
                                        ForEach(Array(request.suggest.enumerated()), id: \.element.id) { idx, pick in
                                            if let ex = store.exerciseMap[pick.id] {
                                                pickerRow(ex, reason: pick.reason)
                                                if idx < request.suggest.count - 1 {
                                                    Divider().overlay(palette.sep)
                                                }
                                            }
                                        }
                                    }
                                    .hevyGroup(palette)
                                }
                            }

                            // Quick create
                            if !typed.isEmpty && !exactExists && (source == .all || base.isEmpty) {
                                Button {
                                    quickCreateAndPick(name: typed)
                                } label: {
                                    HStack(spacing: 10.8) {
                                        Image(systemName: "plus.circle.fill")
                                            .font(.system(size: 18))
                                            .foregroundStyle(palette.accentText)
                                        VStack(alignment: .leading, spacing: 1.8) {
                                            Text("Add “\(typed)”")
                                                .font(.system(size: 14.4, weight: .semibold))
                                                .foregroundStyle(palette.accentText)
                                            let g = GuessExerciseEngine.guessExercise(name: typed, library: store.exercises)
                                            if !g.primary.isEmpty {
                                                Text(g.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", "))
                                                    .font(.system(size: 10.8))
                                                    .foregroundStyle(palette.text2)
                                            }
                                        }
                                        Spacer()
                                    }
                                    .padding(12.6)
                                    .hevyGroup(palette)
                                }
                                .buttonStyle(.hevyPress)
                            }

                            if base.isEmpty && source == .mine {
                                VStack(spacing: 9) {
                                    Text("No matching exercises in My Exercises")
                                        .font(.system(size: 13.5, weight: .medium))
                                        .foregroundStyle(palette.text2)
                                    Button {
                                        Haptics.tap()
                                        source = .all
                                    } label: {
                                        Text(typed.isEmpty ? "Show all exercises" : "Search all exercises")
                                            .font(.system(size: 12.6, weight: .semibold))
                                            .foregroundStyle(palette.accentText)
                                            .padding(.horizontal, 16)
                                            .padding(.vertical, 7.2)
                                            .background(Capsule().fill(palette.accentSoft))
                                    }
                                    .buttonStyle(.hevyPress)
                                }
                                .padding(.vertical, 27)
                            } else {
                                // Lazy rows (a plain VStack built all ~500 Canvas thumbnails at once).
                                LazyVStack(spacing: 0) {
                                ForEach(Array(base.enumerated()), id: \.element.id) { idx, ex in
                                    let r: CGFloat = 22
                                    let top: CGFloat = idx == 0 ? r : 0
                                    let bottom: CGFloat = idx == base.count - 1 ? r : 0
                                    pickerRow(ex, reason: nil)
                                        .overlay(alignment: .bottom) {
                                            if idx < base.count - 1 {
                                                Rectangle().fill(palette.sep).frame(height: 0.5)
                                            }
                                        }
                                        .background(palette.surface)
                                        .clipShape(UnevenRoundedRectangle(topLeadingRadius: top, bottomLeadingRadius: bottom, bottomTrailingRadius: bottom, topTrailingRadius: top, style: .continuous))
                                }
                                }
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.bottom, picked.isEmpty ? 28 : 96)
                    }
                }

                if !picked.isEmpty && !request.single {
                    VStack {
                        AccentPillButton(
                            title: "Add \(UnitFormat.plural(picked.count, "exercise"))",
                            palette: palette
                        ) {
                            Haptics.success()
                            request.onPick(picked)
                            dismiss()
                        }
                        .padding(.horizontal, 16)
                        .padding(.bottom, 10.8)
                    }
                    .background(
                        LinearGradient(colors: [palette.bg.opacity(0), palette.bg.opacity(0.95), palette.bg], startPoint: .top, endPoint: .bottom)
                            .ignoresSafeArea()
                    )
                }
            }
            .navigationTitle(request.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Haptics.tap()
                        router.present(.exerciseNew(initialName: typed.isEmpty ? nil : typed) { newId in
                            if request.single {
                                request.onPick([newId])
                                dismiss()
                            } else if !picked.contains(newId) {
                                picked.append(newId)
                            }
                        })
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .onAppear {
                guard !initialized else { return }
                initialized = true
                source = mineIds.count >= 6 ? .mine : .all
            }
        }
    }

    private func muscleChip(_ id: MuscleId?, label: String) -> some View {
        let on = muscle == id
        return Button {
            Haptics.tick()
            muscle = id
        } label: {
            Text(label)
                .font(.system(size: 11.7, weight: .semibold))
                .foregroundStyle(on ? palette.onAccent : palette.text2)
                .padding(.horizontal, 11.7)
                .padding(.vertical, 6.3)
                .background(Capsule().fill(on ? palette.accentColor : palette.surface))
        }
        .buttonStyle(.hevyPress)
    }

    private func pickerRow(_ ex: Exercise, reason: String?) -> some View {
        let isPicked = picked.contains(ex.id)
        return Button {
            Haptics.tap()
            if request.single {
                request.onPick([ex.id])
                dismiss()
            } else {
                if let idx = picked.firstIndex(of: ex.id) {
                    picked.remove(at: idx)
                } else {
                    picked.append(ex.id)
                    if !query.isEmpty { query = "" }
                }
            }
        } label: {
            HStack(spacing: 10.8) {
                ExerciseAnatomyThumb(exercise: ex, model: store.profile.bodyModel, palette: palette, size: CGSize(width: 44, height: 50))
                VStack(alignment: .leading, spacing: 2.7) {
                    Text(ex.name)
                        .font(.system(size: 14.4, weight: .semibold))
                        .foregroundStyle(palette.text)
                    Text(
                        reason ?? (
                            ex.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", ")
                                + " · " + ex.equipment.label
                        )
                    )
                    .font(.system(size: 11.7))
                    .foregroundStyle(reason != nil ? palette.accentText : palette.text2)
                    .lineLimit(1)
                }
                Spacer()
                if !request.single {
                    ZStack {
                        Circle()
                            .strokeBorder(isPicked ? palette.accentColor : palette.text3, lineWidth: 2)
                            .background(Circle().fill(isPicked ? palette.accentColor : Color.clear))
                        if isPicked {
                            Image(systemName: "checkmark")
                                .font(.system(size: 10.8, weight: .heavy))
                                .foregroundStyle(palette.onAccent)
                        }
                    }
                    .frame(width: 21.6, height: 21.6)
                }
            }
            .padding(10.8)
        }
        .buttonStyle(.hevyPress)
    }

    private func quickCreateAndPick(name: String) {
        let g = GuessExerciseEngine.guessExercise(name: name, library: store.exercises)
        let created = Exercise(
            id: UnitFormat.uid(),
            name: name,
            primary: g.primary,
            secondary: g.secondary,
            equipment: g.equipment,
            custom: true
        )
        store.saveExercise(created)
        Haptics.success()
        if request.single {
            request.onPick([created.id])
            dismiss()
        } else {
            picked.append(created.id)
            query = ""
            store.showToast("\(created.name) added")
        }
    }
}
