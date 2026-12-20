import SwiftUI

public struct ExerciseNewView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    public let initialName: String?
    public let onCreated: (@MainActor (String) -> Void)?
    public let palette: AppPalette

    @State private var name: String = ""
    @State private var customAdjust: Bool = false
    @State private var primary: [MuscleId] = []
    @State private var equipment: Equipment = .other
    @State private var initialized: Bool = false

    public var body: some View {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let guess = GuessExerciseEngine.guessExercise(name: trimmed, library: store.exercises)
        let activePrimary = customAdjust ? primary : guess.primary
        let activeSecondary = customAdjust ? MuscleCatalog.inferSecondary(primary: primary) : guess.secondary
        let activeEquip = customAdjust ? equipment : guess.equipment

        let mapColors: [MuscleId: Color] = {
            var m: [MuscleId: Color] = [:]
            for sec in activeSecondary { m[sec] = palette.accentColor.opacity(0.32) }
            for pri in activePrimary { m[pri] = palette.accentColor }
            return m
        }()

        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(alignment: .leading, spacing: 16.2) {
                        VStack(alignment: .leading, spacing: 7.2) {
                            Text("Exercise name")
                                .font(.system(size: 12.6, weight: .semibold))
                                .foregroundStyle(palette.text2)
                            TextField("e.g. Cable Lateral Raise", text: $name)
                                .font(.system(size: 16.2, weight: .semibold))
                                .foregroundStyle(palette.text)
                                .padding(12.6)
                                .background(RoundedRectangle(cornerRadius: 12.6, style: .continuous).fill(palette.surface2))
                                .onChange(of: name) { _, v in
                                    if v.count > 50 { name = String(v.prefix(50)) }
                                }
                        }
                        .hevyCard(palette)

                        // Auto-guess preview card
                        if !trimmed.isEmpty {
                            VStack(alignment: .leading, spacing: 7.2) {
                                HStack {
                                    Text("Trains")
                                        .font(.system(size: 12.6, weight: .medium))
                                        .foregroundStyle(palette.text2)
                                    Spacer()
                                    Text(activePrimary.isEmpty ? "None detected" : activePrimary.map { MuscleCatalog.profile($0).name }.joined(separator: ", "))
                                        .font(.system(size: 13.5, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                }
                                HStack {
                                    Text("Equipment")
                                        .font(.system(size: 12.6, weight: .medium))
                                        .foregroundStyle(palette.text2)
                                    Spacer()
                                    Text(activeEquip.label)
                                        .font(.system(size: 13.5, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                }
                                if !customAdjust, let like = guess.like {
                                    Text("Same muscles as \(like)")
                                        .font(.system(size: 11.7))
                                        .foregroundStyle(palette.accentText)
                                        .padding(.top, 1.8)
                                }
                            }
                            .hevyCard(palette)
                        }

                        Button {
                            Haptics.tap()
                            if !customAdjust {
                                primary = guess.primary
                                equipment = guess.equipment
                            }
                            withAnimation(.spring(duration: 0.35)) {
                                customAdjust.toggle()
                            }
                        } label: {
                            HStack {
                                Text(customAdjust ? "Hide muscle picker" : (activePrimary.isEmpty ? "Pick the muscles" : "Adjust muscles or equipment"))
                                    .font(.system(size: 13.5, weight: .semibold))
                                    .foregroundStyle(palette.accentText)
                                Spacer()
                                Image(systemName: customAdjust ? "chevron.up" : "chevron.down")
                                    .foregroundStyle(palette.accentText)
                            }
                            .hevyCard(palette)
                        }
                        .buttonStyle(.hevyPress)

                        if customAdjust {
                            // Equipment chips
                            VStack(alignment: .leading, spacing: 9) {
                                Text("Equipment")
                                    .font(.system(size: 12.6, weight: .semibold))
                                    .foregroundStyle(palette.text2)
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 7.2) {
                                        ForEach(Equipment.allCases) { eq in
                                            let on = equipment == eq
                                            Button {
                                                Haptics.tick()
                                                equipment = eq
                                            } label: {
                                                Text(eq.label)
                                                    .font(.system(size: 12.6, weight: .semibold))
                                                    .foregroundStyle(on ? palette.onAccent : palette.text)
                                                    .padding(.horizontal, 12.6)
                                                    .padding(.vertical, 7.2)
                                                    .background(Capsule().fill(on ? palette.accentColor : palette.surface2))
                                            }
                                            .buttonStyle(.hevyPress)
                                        }
                                    }
                                }
                            }
                            .hevyCard(palette)

                            // Interactive body map muscle picker
                            VStack(alignment: .leading, spacing: 7.2) {
                                Text("Tap the body to toggle primary muscles")
                                    .font(.system(size: 11.7))
                                    .foregroundStyle(palette.text2)
                                    .padding(.horizontal, 3.6)

                                BodyMapView(model: store.profile.bodyModel, colors: mapColors, palette: palette, height: 310) { tapped in
                                    if let idx = primary.firstIndex(of: tapped) {
                                        primary.remove(at: idx)
                                    } else {
                                        primary.append(tapped)
                                    }
                                }
                            }
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle("New Exercise")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save(primary: activePrimary, secondary: activeSecondary, equipment: activeEquip) }
                        .fontWeight(.bold)
                        .foregroundStyle(palette.accentText)
                }
            }
            .onAppear {
                guard !initialized else { return }
                initialized = true
                if let initialName { name = initialName }
            }
        }
    }

    private func save(primary: [MuscleId], secondary: [MuscleId], equipment: Equipment) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            store.showToast("Name the exercise")
            return
        }
        if store.exercises.contains(where: { $0.name.lowercased() == trimmed.lowercased() }) {
            store.showToast("\(trimmed) is already in your list")
            return
        }
        let created = Exercise(
            id: UnitFormat.uid(),
            name: trimmed,
            primary: primary,
            secondary: secondary,
            equipment: equipment,
            custom: true
        )
        store.saveExercise(created)
        Haptics.success()
        store.showToast("\(created.name) added")
        onCreated?(created.id)
        dismiss()
    }
}
