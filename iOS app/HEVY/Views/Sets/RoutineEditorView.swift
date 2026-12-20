import SwiftUI

public struct RoutineEditorView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss

    public let routineId: String?
    public let palette: AppPalette

    @State private var name: String = ""
    @State private var color: RoutineColor = .yellow
    @State private var icon: RoutineIconName = .dumbbell
    @State private var exercises: [RoutineExercise] = []
    @State private var showIconRing: Bool = false
    @State private var loaded: Bool = false

    private var existing: Routine? {
        routineId.flatMap { id in store.routines.first(where: { $0.id == id }) }
    }

    public var body: some View {
        let totalSets = exercises.reduce(0) { $0 + $1.sets }
        let estMin = max(10, Int((Double(totalSets) * 2.5).rounded()))

        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(spacing: 16.2) {
                        // Hero Card
                        HStack(spacing: 12.6) {
                            RoutineIconView(iconName: icon.rawValue, color: color, size: 21.6, withTile: true)
                            VStack(alignment: .leading, spacing: 3.6) {
                                TextField("Workout name", text: $name)
                                    .hevyFont(18, weight: .bold)
                                    .foregroundStyle(palette.text)
                                    .onChange(of: name) { _, v in
                                        if v.count > 40 { name = String(v.prefix(40)) }
                                    }
                                Text("\(UnitFormat.plural(exercises.count, "exercise")) · \(UnitFormat.plural(totalSets, "set")) · ~\(estMin) min")
                                    .hevyFont(11.7)
                                    .foregroundStyle(palette.text2)
                            }
                        }
                        .hevyCard(palette)

                        // Icon Picker Section (Collapsible Orbital IconRing)
                        VStack(spacing: 10.8) {
                            Button {
                                Haptics.tap()
                                withAnimation(.spring(duration: 0.35)) {
                                    showIconRing.toggle()
                                }
                            } label: {
                                HStack {
                                    Text("Icon")
                                        .hevyFont(14.4, weight: .semibold)
                                        .foregroundStyle(palette.text)
                                    Spacer()
                                    Label(icon.label, systemImage: icon.sfSymbol)
                                        .hevyFont(12.6, weight: .medium)
                                        .foregroundStyle(color.color)
                                    Image(systemName: showIconRing ? "chevron.up" : "chevron.down")
                                        .hevyFont(10.8, weight: .bold)
                                        .foregroundStyle(palette.text3)
                                }
                            }
                            .buttonStyle(.hevyPress)

                            if showIconRing {
                                IconRingView(selected: $icon, color: color, palette: palette)
                                    .padding(.vertical, 5.4)
                            }
                        }
                        .hevyCard(palette)

                        // Color Dots Card
                        VStack(alignment: .leading, spacing: 10.8) {
                            Text("Colour")
                                .hevyFont(13.5, weight: .semibold)
                                .foregroundStyle(palette.text2)

                            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 9), count: 5), spacing: 10.8) {
                                ForEach(RoutineColor.allCases) { c in
                                    Button {
                                        Haptics.tap()
                                        color = c
                                    } label: {
                                        ZStack {
                                            Circle()
                                                .fill(c.color)
                                                .frame(width: 30.6, height: 30.6)
                                            if color == c {
                                                Circle()
                                                    .strokeBorder(palette.text, lineWidth: 2.5)
                                                    .frame(width: 37.8, height: 37.8)
                                            }
                                        }
                                        .frame(height: 39.6)
                                    }
                                    .buttonStyle(.hevyPress)
                                }
                            }
                        }
                        .hevyCard(palette)

                        // Exercises Section
                        VStack(alignment: .leading, spacing: 9) {
                            HStack {
                                Text("Exercises")
                                    .hevyFont(13.5, weight: .semibold)
                                    .foregroundStyle(palette.text2)
                                Spacer()
                                Text("\(exercises.count)")
                                    .hevyFont(12.6, weight: .medium, mono: true)
                                    .foregroundStyle(palette.text3)
                            }
                            .padding(.horizontal, 3.6)

                            VStack(spacing: 0) {
                                ForEach(Array(exercises.enumerated()), id: \.element.exerciseId) { i, re in
                                    let ex = store.exerciseMap[re.exerciseId]
                                    VStack(spacing: 10.8) {
                                        HStack(spacing: 9) {
                                            Text("\(i + 1)")
                                                .hevyFont(11.7, weight: .bold, mono: true)
                                                .foregroundStyle(palette.text3)
                                                .frame(width: 19.8)
                                            VStack(alignment: .leading, spacing: 1.8) {
                                                Text(ex?.name ?? re.exerciseId)
                                                    .hevyFont(14.4, weight: .semibold)
                                                    .foregroundStyle(palette.text)
                                                if let primary = ex?.primary, !primary.isEmpty {
                                                    Text(primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", "))
                                                        .hevyFont(10.8)
                                                        .foregroundStyle(palette.text2)
                                                }
                                            }
                                            Spacer()
                                            HStack(spacing: 5.4) {
                                                Button {
                                                    guard i > 0 else { return }
                                                    Haptics.tick()
                                                    exercises.swapAt(i, i - 1)
                                                } label: {
                                                    Image(systemName: "arrow.up")
                .accessibilityLabel("Move up")
                                                        .hevyFont(11.7, weight: .semibold)
                                                        .foregroundStyle(i > 0 ? palette.text2 : palette.text3)
                                                        .frame(width: 25.2, height: 25.2)
                                                        .background(Circle().fill(palette.surface2))
                                                }
                                                .buttonStyle(.hevyPress)
                                                .disabled(i == 0)

                                                Button {
                                                    guard i + 1 < exercises.count else { return }
                                                    Haptics.tick()
                                                    exercises.swapAt(i, i + 1)
                                                } label: {
                                                    Image(systemName: "arrow.down")
                .accessibilityLabel("Move down")
                                                        .hevyFont(11.7, weight: .semibold)
                                                        .foregroundStyle(i + 1 < exercises.count ? palette.text2 : palette.text3)
                                                        .frame(width: 25.2, height: 25.2)
                                                        .background(Circle().fill(palette.surface2))
                                                }
                                                .buttonStyle(.hevyPress)
                                                .disabled(i + 1 >= exercises.count)

                                                Button {
                                                    Haptics.tap()
                                                    exercises.remove(at: i)
                                                } label: {
                                                    Image(systemName: "trash")
                .accessibilityLabel("Delete")
                                                        .hevyFont(11.7, weight: .semibold)
                                                        .foregroundStyle(palette.bad)
                                                        .frame(width: 25.2, height: 25.2)
                                                        .background(Circle().fill(palette.bad.opacity(0.14)))
                                                }
                                                .buttonStyle(.hevyPress)
                                            }
                                        }

                                        HStack {
                                            HStack(spacing: 7.2) {
                                                Text("Sets")
                                                    .hevyFont(11.7, weight: .medium)
                                                    .foregroundStyle(palette.text2)
                                                HevyStepper(
                                                    value: Binding(
                                                        get: { exercises[safe: i]?.sets ?? 3 },
                                                        set: { if exercises.indices.contains(i) { exercises[i].sets = $0 } }
                                                    ),
                                                    range: 1...10,
                                                    palette: palette
                                                )
                                            }
                                            Spacer()
                                            HStack(spacing: 7.2) {
                                                Text("Reps")
                                                    .hevyFont(11.7, weight: .medium)
                                                    .foregroundStyle(palette.text2)
                                                HevyStepper(
                                                    value: Binding(
                                                        get: { exercises[safe: i]?.reps ?? 10 },
                                                        set: { if exercises.indices.contains(i) { exercises[i].reps = $0 } }
                                                    ),
                                                    range: 1...30,
                                                    palette: palette
                                                )
                                            }
                                        }
                                    }
                                    .padding(12.6)

                                    Divider().overlay(palette.sep)
                                }

                                Button {
                                    Haptics.tap()
                                    router.present(.picker(PickerRequest(title: "Add Exercises", suggest: [], single: false) { ids in
                                        let have = Set(exercises.map(\.exerciseId))
                                        for id in ids where !have.contains(id) {
                                            exercises.append(RoutineExercise(exerciseId: id, sets: 3, reps: 10))
                                        }
                                    }))
                                } label: {
                                    HStack(spacing: 7.2) {
                                        Image(systemName: "plus.circle.fill")
                                        Text("Add exercises")
                                            .hevyFont(14.4, weight: .semibold)
                                    }
                                    .foregroundStyle(palette.accentText)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 16)
                                }
                                .buttonStyle(.hevyPress)
                            }
                            .hevyGroup(palette)
                        }

                        if let existing {
                            Button {
                                store.confirm("Delete \"\(existing.name)\"? Past sessions are kept.", okTitle: "Delete", destructive: true) {
                                    store.deleteRoutine(existing.id)
                                    router.clearAllAndGo(tab: .sets)
                                }
                            } label: {
                                Text("Delete workout")
                                    .hevyFont(14.4, weight: .semibold)
                                    .foregroundStyle(palette.bad)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 12.6)
                                    .background(RoundedRectangle(cornerRadius: 14.4, style: .continuous).fill(palette.bad.opacity(0.12)))
                            }
                            .buttonStyle(.hevyPress)
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle(existing != nil ? "Edit Workout" : "New Workout")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save() }
                        .fontWeight(.bold)
                        .foregroundStyle(palette.accentText)
                }
            }
            .onAppear {
                guard !loaded else { return }
                loaded = true
                if let r = existing {
                    name = r.name
                    color = r.color
                    icon = RoutineIconName.from(raw: r.icon)
                    exercises = r.exercises
                    showIconRing = false
                } else {
                    showIconRing = true
                }
            }
        }
    }

    private func save() {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            store.showToast("Give the workout a name")
            return
        }
        let routine = Routine(
            id: existing?.id ?? UnitFormat.uid(),
            name: trimmed,
            color: color,
            icon: icon.rawValue,
            exercises: exercises
        )
        store.saveRoutine(routine)
        Haptics.success()
        dismiss()
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
