import SwiftUI
import UniformTypeIdentifiers

public struct ImportWorkoutsView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    @State private var showPicker: Bool = false
    @State private var parsedFile: ParsedCSVFile? = nil
    @State private var unit: WeightUnit = .kg
    @State private var errorMsg: String? = nil
    @State private var importedCount: Int? = nil

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(alignment: .leading, spacing: 16.2) {
                    Text("Bring your training history from Hevy, Strong, FitNotes or any standard workout CSV.")
                        .font(.system(size: 12.6))
                        .foregroundStyle(palette.text2)

                    if let done = importedCount {
                        VStack(spacing: 12.6) {
                            Image(systemName: "checkmark.circle.fill")
                                .font(.system(size: 46.8))
                                .foregroundStyle(palette.good)
                            Text("\(UnitFormat.plural(done, "workout")) imported")
                                .font(.system(size: 21.6, weight: .bold))
                                .foregroundStyle(palette.text)
                            Text("They’re in your Sessions, oldest first.")
                                .font(.system(size: 13.5))
                                .foregroundStyle(palette.text2)
                            AccentPillButton(title: "See my sessions", palette: palette) {
                                dismiss()
                                router.clearAllAndGo(tab: .sessions)
                            }
                            .padding(.top, 5.4)
                        }
                        .frame(maxWidth: .infinity)
                        .hevyCard(palette)
                    } else if let file = parsedFile {
                        let plan = WorkoutImporter.planImport(
                            file: file,
                            unit: unit,
                            exercises: store.exercises,
                            existing: store.sessions
                        )
                        let firstDate = file.workouts.first.map { UnitFormat.fmtDate($0.startedAt, style: .dayMonthYear) } ?? ""
                        let lastDate = file.workouts.last.map { UnitFormat.fmtDate($0.startedAt, style: .dayMonthYear) } ?? ""

                        VStack(alignment: .leading, spacing: 10.8) {
                            Text("FROM \(file.source.rawValue.uppercased())")
                                .font(.system(size: 9.9, weight: .heavy))
                                .tracking(1.2)
                                .foregroundStyle(palette.accentText)

                            Text("\(UnitFormat.plural(plan.sessions.count, "new workout"))")
                                .font(.system(size: 27, weight: .heavy))
                                .foregroundStyle(palette.text)

                            Text("\(UnitFormat.plural(plan.sets, "set")) · \(firstDate) – \(lastDate)")
                                .font(.system(size: 12.6))
                                .foregroundStyle(palette.text2)

                            Divider().overlay(palette.sep)

                            VStack(alignment: .leading, spacing: 5.4) {
                                Text("• \(UnitFormat.plural(plan.matched, "exercise")) matched to library")
                                if !plan.newExercises.isEmpty {
                                    Text("• \(UnitFormat.plural(plan.newExercises.count, "new custom exercise")) will be created")
                                }
                                if plan.duplicates > 0 {
                                    Text("• \(UnitFormat.plural(plan.duplicates, "duplicate workout")) skipped")
                                        .foregroundStyle(palette.warn)
                                }
                            }
                            .font(.system(size: 12.6))
                            .foregroundStyle(palette.text2)
                        }
                        .hevyCard(palette)

                        VStack(alignment: .leading, spacing: 7.2) {
                            Text("Weights in this file are in")
                                .font(.system(size: 12.6, weight: .semibold))
                                .foregroundStyle(palette.text2)
                            SegmentedGlassPicker(
                                options: [(.kg, "kg"), (.lb, "lbs")],
                                selection: $unit,
                                palette: palette
                            )
                            if let guessed = file.unit {
                                Text("Detected \(guessed == .lb ? "pounds" : "kilograms") from file headers.")
                                    .font(.system(size: 10.8))
                                    .foregroundStyle(palette.text3)
                            }
                        }
                        .hevyCard(palette)

                        AccentPillButton(
                            title: plan.sessions.isEmpty ? "Nothing new to import" : "Import \(UnitFormat.plural(plan.sessions.count, "workout"))",
                            palette: palette,
                            disabled: plan.sessions.isEmpty
                        ) {
                            store.importSessions(plan.sessions, newExercises: plan.newExercises)
                            Haptics.success()
                            importedCount = plan.sessions.count
                            store.showToast("Imported \(UnitFormat.plural(plan.sessions.count, "workout"))")
                        }

                        Button {
                            parsedFile = nil
                            showPicker = true
                        } label: {
                            Text("Choose a different file")
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.accentText)
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.hevyPress)
                    } else {
                        Text("Export from your app first")
                            .font(.system(size: 12.6, weight: .semibold))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 3.6)

                        VStack(alignment: .leading, spacing: 0) {
                            guideRow("Hevy", "Profile → Settings → Export & Import Data → Export Workouts")
                            Divider().overlay(palette.sep)
                            guideRow("Strong", "Settings → Export Strong Data (CSV)")
                            Divider().overlay(palette.sep)
                            guideRow("FitNotes", "Settings → Spreadsheet Export")
                            Divider().overlay(palette.sep)
                            guideRow("Others", "Any CSV with date, exercise name, weight and reps columns")
                        }
                        .hevyGroup(palette)

                        AccentPillButton(title: "Choose CSV file", systemImage: "doc.text.fill", palette: palette) {
                            showPicker = true
                        }

                        if let errorMsg {
                            Text(errorMsg)
                                .font(.system(size: 12.6, weight: .medium))
                                .foregroundStyle(palette.bad)
                        }
                    }
                }
                .padding(16)
            }
        }
        .navigationTitle("Import workouts")
        .navigationBarTitleDisplayMode(.inline)
        .fileImporter(isPresented: $showPicker, allowedContentTypes: [.commaSeparatedText, .plainText]) { result in
            handlePick(result)
        }
    }

    private func guideRow(_ app: String, _ steps: String) -> some View {
        VStack(alignment: .leading, spacing: 2.7) {
            Text(app)
                .font(.system(size: 14.4, weight: .bold))
                .foregroundStyle(palette.text)
            Text(steps)
                .font(.system(size: 11.7))
                .foregroundStyle(palette.text2)
        }
        .padding(12.6)
    }

    private func handlePick(_ result: Result<URL, Error>) {
        errorMsg = nil
        switch result {
        case .success(let url):
            let accessed = url.startAccessingSecurityScopedResource()
            defer { if accessed { url.stopAccessingSecurityScopedResource() } }
            do {
                let text = try String(contentsOf: url, encoding: .utf8)
                let parsed = try WorkoutImporter.readExport(text)
                parsedFile = parsed
                unit = parsed.unit ?? store.weightUnit
                Haptics.success()
            } catch {
                errorMsg = error.localizedDescription
            }
        case .failure:
            break
        }
    }
}
