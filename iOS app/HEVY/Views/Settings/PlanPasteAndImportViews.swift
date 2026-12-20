import SwiftUI
import UIKit

public struct PlanPasteSheetView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    @State private var reply: String = ""

    public var body: some View {
        ZStack {
            palette.halfSheetBg.ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    SettingsTileIcon(systemName: "wand.and.sparkles", color: palette.accentColor, foreground: palette.onAccent, size: 42)
                        .padding(.top, 8)

                    Text("Paste your new plan")
                        .font(.system(size: 26, weight: .heavy))
                        .foregroundStyle(palette.text)

                    VStack(alignment: .leading, spacing: 6) {
                        Text("1. In ChatGPT or Claude, copy the whole reply")
                        Text("2. Tap Paste: HEVY builds the workouts for you")
                    }
                    .font(.system(size: 14))
                    .foregroundStyle(palette.text2)

                    AccentPillButton(title: "Paste & build workouts", systemImage: "doc.on.clipboard.fill", palette: palette) {
                        if let clip = UIPasteboard.general.string, !clip.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            reply = clip
                            build(clip)
                        } else {
                            store.showToast("Nothing copied yet: copy the AI’s whole reply first")
                        }
                    }

                    TextEditor(text: $reply)
                        .frame(minHeight: 88)
                        .scrollContentBackground(.hidden)
                        .padding(10)
                        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(palette.surface2))
                        .overlay(alignment: .topLeading) {
                            if reply.isEmpty {
                                Text("…or paste the reply here")
                                    .font(.system(size: 14))
                                    .foregroundStyle(palette.text3)
                                    .padding(16)
                                    .allowsHitTesting(false)
                            }
                        }

                    if !reply.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        Button {
                            build(reply)
                        } label: {
                            Text("Build workouts")
                                .font(.system(size: 16, weight: .semibold))
                                .foregroundStyle(palette.text)
                                .frame(maxWidth: .infinity)
                                .frame(height: 46)
                                .glassEffect(.regular.interactive(), in: .capsule)
                        }
                        .buttonStyle(.plain)
                    }

                    Button {
                        PlanImportService.snoozePlan()
                        dismiss()
                    } label: {
                        Text("Not now")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(palette.text2)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                    }
                    .buttonStyle(.plain)
                }
                .padding(20)
            }
        }
    }

    private func build(_ text: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            store.showToast("Paste the AI’s reply first")
            return
        }
        Haptics.tap()
        PlanImportService.clearAwaitingPlan()
        dismiss()
        Task {
            try? await Task.sleep(nanoseconds: 250_000_000)
            router.present(.planImport(text: trimmed))
        }
    }
}

public struct PlanImportView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss

    public let text: String
    public let palette: AppPalette

    @State private var step: Int = 0
    @State private var replaceExisting: Bool = false

    private var parsedResult: Result<ImportedAIPlan, Error> {
        Result { try PlanImportService.extractPlan(from: text) }
    }

    public var body: some View {
        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                switch parsedResult {
                case .failure(let err):
                    VStack(spacing: 12) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .font(.system(size: 40))
                            .foregroundStyle(palette.warn)
                        Text("Couldn’t import that")
                            .font(.system(size: 22, weight: .bold))
                            .foregroundStyle(palette.text)
                        Text(err.localizedDescription)
                            .font(.system(size: 15))
                            .foregroundStyle(palette.text2)
                            .multilineTextAlignment(.center)
                    }
                    .padding(32)

                case .success(let plan):
                    if step < 3 {
                        VStack(spacing: 22) {
                            Image(systemName: "sparkles")
                                .font(.system(size: 44, weight: .bold))
                                .foregroundStyle(palette.accentText)
                            VStack(alignment: .leading, spacing: 12) {
                                stepRow("Reading the plan", done: step >= 1)
                                stepRow("Matching exercises", done: step >= 2)
                                stepRow("Building your workouts", done: step >= 3)
                            }
                        }
                        .padding(32)
                        .task {
                            for i in 1...3 {
                                try? await Task.sleep(nanoseconds: 450_000_000)
                                withAnimation { step = i }
                            }
                        }
                    } else {
                        let resolved = PlanImportService.resolveExercises(plan: plan, library: store.exercises)
                        let allEx = resolved.flatMap { $0 }
                        let newCount = Set(allEx.filter(\.isNew).map(\.exercise.id)).count

                        ScrollView {
                            VStack(alignment: .leading, spacing: 16) {
                                Text("\(UnitFormat.plural(plan.days.count, "workout")) · \(UnitFormat.plural(allEx.count, "exercise"))\(newCount > 0 ? " · \(newCount) new to your library" : "")")
                                    .font(.system(size: 14, weight: .medium))
                                    .foregroundStyle(palette.text2)

                                ForEach(Array(plan.days.enumerated()), id: \.offset) { di, day in
                                    VStack(alignment: .leading, spacing: 10) {
                                        Text(day.name)
                                            .font(.system(size: 18, weight: .bold))
                                            .foregroundStyle(palette.text)

                                        ForEach(Array(resolved[di].enumerated()), id: \.offset) { ei, item in
                                            HStack {
                                                VStack(alignment: .leading, spacing: 2) {
                                                    HStack(spacing: 6) {
                                                        Text(item.exercise.name)
                                                            .font(.system(size: 15, weight: .semibold))
                                                            .foregroundStyle(palette.text)
                                                        if item.isNew {
                                                            Text("New")
                                                                .font(.system(size: 10, weight: .bold))
                                                                .foregroundStyle(palette.onAccent)
                                                                .padding(.horizontal, 6)
                                                                .padding(.vertical, 2)
                                                                .background(Capsule().fill(palette.accentColor))
                                                        }
                                                    }
                                                    Text(
                                                        item.exercise.primary.isEmpty
                                                            ? "Muscles unknown"
                                                            : item.exercise.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", ")
                                                    )
                                                    .font(.system(size: 12))
                                                    .foregroundStyle(palette.text2)
                                                }
                                                Spacer()
                                                Text("\(item.plan.sets) × \(item.plan.reps)")
                                                    .font(.system(size: 14, weight: .semibold).monospacedDigit())
                                                    .foregroundStyle(palette.text2)
                                            }
                                            if ei < resolved[di].count - 1 {
                                                Divider().overlay(palette.sep)
                                            }
                                        }
                                    }
                                    .hevyCard(palette)
                                }

                                if !store.routines.isEmpty {
                                    Toggle(isOn: $replaceExisting) {
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text("Replace my current workouts")
                                                .font(.system(size: 16, weight: .semibold))
                                                .foregroundStyle(palette.text)
                                            Text("Otherwise the plan is added next to them")
                                                .font(.system(size: 13))
                                                .foregroundStyle(palette.text2)
                                        }
                                    }
                                    .tint(palette.accentColor)
                                    .hevyCard(palette)
                                }

                                AccentPillButton(
                                    title: replaceExisting
                                        ? "Replace with \(UnitFormat.plural(plan.days.count, "workout"))"
                                        : "Add \(UnitFormat.plural(plan.days.count, "workout"))",
                                    palette: palette
                                ) {
                                    commitPlan(plan: plan, resolved: resolved)
                                }
                            }
                            .padding(16)
                        }
                    }
                }
            }
            .navigationTitle((try? parsedResult.get().name) ?? "Import plan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
        }
    }

    private func stepRow(_ title: String, done: Bool) -> some View {
        HStack(spacing: 12) {
            Image(systemName: done ? "checkmark.circle.fill" : "circle")
                .foregroundStyle(done ? palette.accentText : palette.text3)
            Text(title)
                .font(.system(size: 16, weight: done ? .semibold : .regular))
                .foregroundStyle(done ? palette.text : palette.text2)
        }
    }

    private func commitPlan(plan: ImportedAIPlan, resolved: [[ResolvedPlanExercise]]) {
        let perform = {
            var addedNewIds = Set<String>()
            for row in resolved.flatMap({ $0 }) where row.isNew && !addedNewIds.contains(row.exercise.id) {
                addedNewIds.insert(row.exercise.id)
                store.saveExercise(row.exercise)
            }
            if replaceExisting {
                for r in store.routines { store.deleteRoutine(r.id) }
            }
            let newRoutines = PlanImportService.toRoutines(plan: plan, resolved: resolved)
            store.addRoutines(newRoutines)
            Haptics.success()
            store.showToast("\(UnitFormat.plural(newRoutines.count, "workout")) added")
            dismiss()
            router.clearAllAndGo(tab: .sets)
        }

        if replaceExisting && !store.routines.isEmpty {
            store.confirm("Replace your \(store.routines.count) current workouts with this plan?", okTitle: "Replace", destructive: true) {
                perform()
            }
        } else {
            perform()
        }
    }
}
