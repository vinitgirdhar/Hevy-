import SwiftUI
import UIKit

public struct ExportDataView: View {
    @Environment(AppStore.self) private var store
    public let initialFormat: ExportFormat
    public let palette: AppPalette

    private enum DateRange: String, CaseIterable {
        case m1 = "1M", m3 = "3M", m6 = "6M", y1 = "1Y", all = "All"

        var days: Double? {
            switch self {
            case .m1: 30
            case .m3: 90
            case .m6: 180
            case .y1: 365
            case .all: nil
            }
        }
    }

    @State private var format: ExportFormat = .csv
    @State private var range: DateRange = .all
    @State private var includeWarmups: Bool = true
    @State private var usePounds: Bool = false
    @State private var incHistory: Bool = true
    @State private var incRoutines: Bool = true
    @State private var incCustomEx: Bool = true
    @State private var incProfile: Bool = true
    @State private var shareFileURL: URL? = nil
    @State private var showShareSheet: Bool = false
    @State private var initialized: Bool = false

    public var body: some View {
        let now = UnitFormat.nowMs()
        let filteredSessions: [Session] = {
            guard let days = range.days else { return store.sessions }
            let cutoff = now - days * RecoveryEngine.dayMs
            return store.sessions.filter { $0.startedAt >= cutoff }
        }()
        let totalSets = filteredSessions.reduce(0) { acc, s in
            acc + s.exercises.reduce(0) { a, e in
                a + e.sets.filter { $0.done && (includeWarmups || !$0.isWarmup) }.count
            }
        }
        let isPartialJSON = format == .json && (!incHistory || !incRoutines || !incCustomEx || !incProfile || range != .all)
        let nothingSelected: Bool = {
            if format == .csv { return filteredSessions.isEmpty }
            return !incHistory && !incRoutines && !incCustomEx && !incProfile
        }()

        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(alignment: .leading, spacing: 16.2) {
                    Text("Format")
                        .font(.system(size: 12.6, weight: .semibold))
                        .foregroundStyle(palette.text2)
                        .padding(.horizontal, 3.6)

                    SegmentedGlassPicker(
                        options: [(.csv, "Spreadsheet (CSV)"), (.json, "Backup (JSON)")],
                        selection: $format,
                        palette: palette
                    )

                    Text(
                        format == .csv
                            ? "Opens cleanly in Excel, Numbers or Google Sheets — one row per set."
                            : "Complete portable backup that you can re-import into HEVY anytime."
                    )
                    .font(.system(size: 11.7))
                    .foregroundStyle(palette.text2)
                    .padding(.horizontal, 3.6)

                    if format == .csv || incHistory {
                        Text("Workout history")
                            .font(.system(size: 12.6, weight: .semibold))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 3.6)

                        SegmentedGlassPicker(
                            options: DateRange.allCases.map { ($0, $0.rawValue) },
                            selection: $range,
                            palette: palette
                        )

                        Text("\(range.rawValue) · \(UnitFormat.plural(filteredSessions.count, "workout")) · \(UnitFormat.plural(totalSets, "set"))")
                            .font(.system(size: 11.7, weight: .medium))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 3.6)
                    }

                    Text(format == .csv ? "Options" : "Include")
                        .font(.system(size: 12.6, weight: .semibold))
                        .foregroundStyle(palette.text2)
                        .padding(.horizontal, 3.6)

                    VStack(spacing: 0) {
                        if format == .csv {
                            Toggle("Warm-up sets", isOn: $includeWarmups)
                                .tint(palette.accentColor)
                                .padding(12.6)
                            Divider().overlay(palette.sep)
                            Toggle("Weights in pounds", isOn: $usePounds)
                                .tint(palette.accentColor)
                                .padding(12.6)
                        } else {
                            Toggle("Workout history", isOn: $incHistory)
                                .tint(palette.accentColor)
                                .padding(12.6)
                            Divider().overlay(palette.sep)
                            Toggle("My Workouts", isOn: $incRoutines)
                                .tint(palette.accentColor)
                                .padding(12.6)
                            Divider().overlay(palette.sep)
                            Toggle("Custom exercises", isOn: $incCustomEx)
                                .tint(palette.accentColor)
                                .padding(12.6)
                            Divider().overlay(palette.sep)
                            Toggle("Profile & settings", isOn: $incProfile)
                                .tint(palette.accentColor)
                                .padding(12.6)
                        }
                    }
                    .font(.system(size: 14.4, weight: .medium))
                    .foregroundStyle(palette.text)
                    .hevyGroup(palette)

                    if isPartialJSON {
                        Text("Partial backups won’t include everything on this device.")
                            .font(.system(size: 11.7))
                            .foregroundStyle(palette.warn)
                            .padding(.horizontal, 3.6)
                    }

                    AccentPillButton(
                        title: nothingSelected
                            ? (format == .csv ? "No workouts in this range" : "Pick something to export")
                            : "Export",
                        systemImage: "square.and.arrow.up",
                        palette: palette,
                        disabled: nothingSelected
                    ) {
                        performExport(sessions: filteredSessions)
                    }
                    .padding(.top, 5.4)
                }
                .padding(16)
            }
        }
        .navigationTitle("Export data")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showShareSheet) {
            if let url = shareFileURL {
                ActivityShareSheet(items: [url])
            }
        }
        .onAppear {
            guard !initialized else { return }
            initialized = true
            format = initialFormat
            usePounds = store.weightUnit == .lb
        }
    }

    private func performExport(sessions: [Session]) {
        do {
            let result: (filename: String, content: Data)
            if format == .csv {
                result = DataExporter.exportSessionsCSV(
                    sessions: sessions,
                    exercises: store.exercises,
                    unit: usePounds ? .lb : .kg,
                    includeWarmups: includeWarmups
                )
            } else {
                let data = AppData(
                    profile: incProfile ? store.profile : Profile(),
                    exercises: incCustomEx ? store.exercises : store.exercises.filter { !$0.isCustom },
                    routines: incRoutines ? store.routines : [],
                    sessions: incHistory ? sessions : []
                )
                result = try DataExporter.exportBackupJSON(data)
            }
            let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(result.filename)
            try result.content.write(to: tmp, options: .atomic)
            shareFileURL = tmp
            showShareSheet = true
            Haptics.success()
            store.showToast("Export ready")
        } catch {
            store.showToast("Export failed: \(error.localizedDescription)")
        }
    }
}

public struct ActivityShareSheet: UIViewControllerRepresentable {
    public let items: [Any]

    public func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    public func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
