import SwiftUI
import UniformTypeIdentifiers
import UIKit

public struct SettingsView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    @State private var showJSONImporter = false
    @State private var ageText = ""
    @State private var heightCmText = ""
    @State private var heightFtText = ""
    @State private var heightInText = ""
    @State private var weightText = ""
    @State private var syncedFields = false

    private let restChoices: [(Int, String)] = [
        (45, "45s"), (60, "1m"), (90, "1m 30s"), (120, "2m"), (150, "2m 30s"), (180, "3m"), (240, "4m"),
    ]
    private let idleChoices: [(Int, String)] = [
        (0, "Off"), (10, "10s"), (15, "15s"), (30, "30s"), (60, "1m"),
    ]

    public var body: some View {
        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        profileCard
                            .padding(.top, 8)

                        HevySectionTitle("Personal", palette: palette)
                        personalCard

                        HevySectionTitle("Appearance", palette: palette)
                        appearanceCard

                        HevySectionTitle("Training", palette: palette)
                        trainingGroup

                        HevySectionTitle("AI Coach", palette: palette)
                        VStack(spacing: 0) {
                            // Opens over Settings like the web sheet stack (dismissing first raced the sheet animation).
                            Button {
                                Haptics.tap()
                                router.present(.aiCoach)
                            } label: {
                                HevyRowLabel(palette: palette, icon: "sparkles", tint: TileColor.violet, title: "Send data to AI", sub: "Get coaching from ChatGPT or Claude", chevron: true)
                            }
                            .buttonStyle(.hevyPress)
                        }
                        .hevyGroup(palette, cornerRadius: HevyMetrics.radius)

                        HevySectionTitle("Data", palette: palette)
                        dataGroup

                        HevySectionTitle("More", palette: palette)
                        VStack(spacing: 0) {
                            NavigationLink {
                                AboutView(palette: palette)
                            } label: {
                                HevyRowLabel(palette: palette, icon: "info", tint: TileColor.gray, title: "About HEVY", value: "v\(appVersion)", chevron: true)
                            }
                            .buttonStyle(.hevyPress)
                        }
                        .hevyGroup(palette, cornerRadius: HevyMetrics.radius)

                        VStack(spacing: 5.4) {
                            LogoMarkView(size: 36, isDark: palette.isDark)
                            Text("HEVY")
                                .font(.system(size: 11.7, weight: .bold))
                                .tracking(3.5)
                                .foregroundStyle(palette.text2)
                        }
                        .opacity(0.6)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 30.6)
                        .padding(.bottom, 36)
                    }
                    .padding(.horizontal, 16)
                }
                .scrollDismissesKeyboard(.interactively)
                .safeAreaInset(edge: .top, spacing: 0) {
                    header.hevyHeaderBar(palette)
                }
            }
            .toolbar(.hidden, for: .navigationBar)
            .fileImporter(isPresented: $showJSONImporter, allowedContentTypes: [.json]) { result in
                handleJSONImport(result)
            }
            .onAppear {
                if !syncedFields {
                    syncedFields = true
                    loadPersonalFields()
                }
            }
        }
    }

    private var appVersion: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "5.1.1"
    }

    // Web NavHeader in sheet mode: round close button, centred title.
    private var header: some View {
        HStack {
            Button {
                Haptics.tap()
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 17, weight: .semibold))
            }
            .buttonStyle(HevyHeaderButtonStyle(palette: palette, circle: true))
            .accessibilityLabel("Close")
            Spacer()
            Text("Settings")
                .font(.system(size: 17.1, weight: .semibold))
                .foregroundStyle(palette.text)
            Spacer()
            Color.clear.frame(width: HevyMetrics.headerButton, height: 1)
        }
        .frame(minHeight: 46.8)
        .padding(.top, 6)
    }

    private var profileCard: some View {
        NavigationLink {
            AccountView(palette: palette)
        } label: {
            HStack(spacing: 12.6) {
                AvatarCircleView(profile: store.profile, palette: palette, size: 54)
                Text(store.profile.name)
                    .font(.system(size: 18.9, weight: .bold))
                    .foregroundStyle(palette.text)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(palette.text3)
            }
            .hevyCard(palette, cornerRadius: HevyMetrics.radius, padding: 16.2)
            .contentShape(Rectangle())
        }
        .buttonStyle(.hevyPress)
    }

    private func cardHeading(_ icon: String, _ title: String) -> some View {
        HStack(spacing: 9) {
            Image(systemName: icon)
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(palette.text)
                .frame(width: 20)
            Text(title)
                .font(.system(size: HevyMetrics.rowFont, weight: .bold))
                .foregroundStyle(palette.text)
            Spacer()
        }
    }

    private var appearanceCard: some View {
        let currentBackdrop = Backdrops.find(store.profile.backdrop)
        let activeHex = ThemeEngine.activeAccent(for: store.profile).hex
        return VStack(alignment: .leading, spacing: 10.8) {
            cardHeading("moon", "Theme")
            SegmentedGlassPicker(
                options: [(.dark, "Dark"), (.light, "Light"), (.system, "System")],
                selection: Binding(
                    get: { store.profile.theme },
                    set: { t in store.updateProfile { $0.theme = t } }
                ),
                palette: palette
            )

            // A background brings its own accent, so the picker only exists without one.
            if currentBackdrop == nil {
                cardHeading("paintpalette", "Accent")
                    .padding(.top, 5.4)
                HueSliderView(currentHex: activeHex, palette: palette) { hex in
                    store.updateProfile { $0.accentHex = hex }
                }
            }

            cardHeading("sparkle", "Finish")
                .padding(.top, 5.4)
            SegmentedGlassPicker(
                options: [(.vivid, "Vivid"), (.matte, "Matte")],
                selection: Binding(
                    get: { store.profile.resolvedFinish },
                    set: { f in store.updateProfile { $0.finish = f } }
                ),
                palette: palette
            )

            NavigationLink {
                BackdropStudioView(palette: palette)
            } label: {
                HStack(spacing: 12.6) {
                    RoundedRectangle(cornerRadius: 12.6, style: .continuous)
                        .fill(
                            currentBackdrop.map { bd in
                                AnyShapeStyle(LinearGradient(colors: bd.colors, startPoint: .topLeading, endPoint: .bottomTrailing))
                            } ?? AnyShapeStyle(palette.bg)
                        )
                        .overlay(RoundedRectangle(cornerRadius: 12.6, style: .continuous).strokeBorder(palette.sep, lineWidth: 1))
                        .frame(width: 41.4, height: 41.4)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Background")
                            .font(.system(size: HevyMetrics.rowFont, weight: .bold))
                            .foregroundStyle(palette.text)
                        Text(currentBackdrop?.label ?? "Plain")
                            .font(.system(size: HevyMetrics.subFont))
                            .foregroundStyle(palette.text2)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: "chevron.right")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(palette.text3)
                }
                .padding(9)
                .background(RoundedRectangle(cornerRadius: 16.2, style: .continuous).fill(palette.surface2))
                .contentShape(Rectangle())
            }
            .buttonStyle(.hevyPress)
            .padding(.top, 3.6)
        }
        .hevyCard(palette, cornerRadius: HevyMetrics.radius, padding: 16.2)
    }

    private var trainingGroup: some View {
        VStack(spacing: 0) {
            HevyRowLabel(palette: palette, icon: "flame.fill", tint: TileColor.orange, title: "Weekly streak goal", sub: "Workouts per week to keep the streak") {
                HevyStepper(
                    value: Binding(
                        get: { store.profile.weeklyGoal },
                        set: { g in store.updateProfile { $0.weeklyGoal = g } }
                    ),
                    range: 1...7,
                    palette: palette
                )
            }
            HevyDivider(palette: palette)
            HevyRowLabel(palette: palette, icon: "timer", tint: TileColor.cyan, title: "Rest timer") {
                choicePicker(restChoices, selection: Binding(
                    get: { store.profile.restSeconds },
                    set: { sec in store.updateProfile { $0.restSeconds = sec } }
                ))
            }
            HevyDivider(palette: palette)
            HevyRowLabel(palette: palette, icon: "moon.stars.fill", tint: TileColor.violet, title: "Workout screensaver", sub: "Black screen with the timer when you stop touching") {
                choicePicker(idleChoices, selection: Binding(
                    get: { store.profile.resolvedIdleSeconds },
                    set: { sec in store.updateProfile { $0.idleSeconds = sec } }
                ))
            }
        }
        .hevyGroup(palette, cornerRadius: HevyMetrics.radius)
    }

    // Web `<select class="field">`: 96px box in surface-2.
    private func choicePicker(_ choices: [(Int, String)], selection: Binding<Int>) -> some View {
        Menu {
            Picker("", selection: Binding(
                get: { selection.wrappedValue },
                set: { v in
                    Haptics.tap()
                    selection.wrappedValue = v
                }
            )) {
                ForEach(choices, id: \.0) { val, lbl in
                    Text(lbl).tag(val)
                }
            }
        } label: {
            HStack(spacing: 4) {
                Text(choices.first(where: { $0.0 == selection.wrappedValue })?.1 ?? "\(selection.wrappedValue)s")
                    .font(.system(size: 14.4))
                    .foregroundStyle(palette.text)
                Spacer(minLength: 0)
                Image(systemName: "chevron.up.chevron.down")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(palette.text2)
            }
            .padding(.horizontal, 9)
            .frame(width: 86.4, height: 32.4)
            .background(RoundedRectangle(cornerRadius: 12.6, style: .continuous).fill(palette.surface2))
        }
    }

    private var dataGroup: some View {
        VStack(spacing: 0) {
            NavigationLink {
                ExportDataView(initialFormat: .json, palette: palette)
            } label: {
                HevyRowLabel(palette: palette, icon: "doc.text.fill", tint: TileColor.blue, title: "Export dataset", sub: "Backup file: choose what to include", chevron: true)
            }
            .buttonStyle(.hevyPress)
            HevyDivider(palette: palette)

            NavigationLink {
                ExportDataView(initialFormat: .csv, palette: palette)
            } label: {
                HevyRowLabel(
                    palette: palette,
                    icon: "tablecells.fill",
                    tint: TileColor.green,
                    title: "Export session data",
                    sub: "\(UnitFormat.plural(store.sessions.count, "session")) as CSV: choose the months",
                    chevron: true
                )
            }
            .buttonStyle(.hevyPress)
            HevyDivider(palette: palette)

            NavigationLink {
                ImportWorkoutsView(palette: palette)
            } label: {
                HevyRowLabel(palette: palette, icon: "square.and.arrow.down.fill", tint: TileColor.orange, title: "Import from other apps", sub: "Hevy, Strong, FitNotes and more (CSV)", chevron: true)
            }
            .buttonStyle(.hevyPress)
            HevyDivider(palette: palette)

            Button {
                Haptics.tap()
                showJSONImporter = true
            } label: {
                HevyRowLabel(palette: palette, icon: "square.and.arrow.up", tint: TileColor.mint, title: "Import backup", chevron: true)
            }
            .buttonStyle(.hevyPress)

            if CloudBackupService.shared.isConfigured {
                HevyDivider(palette: palette)
                Button {
                    copyRecoveryCode()
                } label: {
                    HevyRowLabel(
                        palette: palette,
                        icon: "key.fill",
                        tint: TileColor.blue,
                        title: "Recovery code",
                        sub: store.profile.recoveryCode.map { "\(RecoveryCodeService.formatCode($0)) · tap to copy" } ?? "Ready after your first cloud backup"
                    )
                }
                .buttonStyle(.hevyPress)
                HevyDivider(palette: palette)

                Button {
                    Haptics.tap()
                    dismiss()
                    store.showRestoreSheet = true
                } label: {
                    HevyRowLabel(palette: palette, icon: "icloud.and.arrow.down.fill", tint: TileColor.green, title: "Restore from cloud", sub: "Bring your data from another phone", chevron: true)
                }
                .buttonStyle(.hevyPress)
            }

            HevyDivider(palette: palette)
            NavigationLink {
                DeleteAccountView(palette: palette)
            } label: {
                HevyRowLabel(palette: palette, icon: "person.crop.circle.badge.xmark", tint: TileColor.red, title: "Delete account", sub: "Erases this device and the cloud copy", tone: .danger, chevron: true)
            }
            .buttonStyle(.hevyPress)
        }
        .hevyGroup(palette, cornerRadius: HevyMetrics.radius)
    }

    private func persField(_ text: Binding<String>, width: CGFloat, digits: Bool) -> some View {
        TextField("—", text: text)
            .keyboardType(digits ? .numberPad : .decimalPad)
            .multilineTextAlignment(.center)
            .font(.system(size: 14.4, weight: .semibold).monospacedDigit())
            .foregroundStyle(palette.text)
            .frame(width: width, height: 30.6)
            .background(RoundedRectangle(cornerRadius: 8.1, style: .continuous).fill(palette.surface2))
    }

    private func persUnit(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 12.6))
            .foregroundStyle(palette.text2)
            .padding(.trailing, 3.6)
    }

    private var personalCard: some View {
        let wUnit = store.profile.resolvedWeightUnit
        let hUnit = store.profile.resolvedHeightUnit

        return VStack(spacing: 0) {
            HevyRowLabel(palette: palette, icon: "figure.stand", tint: TileColor.indigo, title: "Gender") {
                SegmentedGlassPicker(
                    options: [(.male, "Male"), (.female, "Female")],
                    selection: Binding(
                        get: { store.profile.bodyModel },
                        set: { bm in
                            store.updateProfile { $0.bodyModel = bm }
                            syncProfileSilently()
                        }
                    ),
                    palette: palette
                )
                .frame(width: 135)
            }
            HevyDivider(palette: palette)

            HevyRowLabel(palette: palette, icon: "birthday.cake.fill", tint: TileColor.pink, title: "Age") {
                HStack(spacing: 3.6) {
                    persField($ageText, width: 39.6, digits: true)
                        .onSubmit { commitAge() }
                        .onChange(of: ageText) { _, val in
                            if let n = Int(val), n >= 10 && n <= 100 {
                                store.updateProfile { $0.age = n }
                            }
                        }
                    persUnit("yrs")
                }
            }
            HevyDivider(palette: palette)

            HevyRowLabel(palette: palette, icon: "ruler.fill", tint: TileColor.mint, title: "Height") {
                HStack(spacing: 3.6) {
                    if hUnit == .cm {
                        persField($heightCmText, width: 45, digits: false)
                            .onChange(of: heightCmText) { _, val in
                                if let cm = Double(val.replacingOccurrences(of: ",", with: ".")), cm >= 100 && cm <= 250 {
                                    store.updateProfile { $0.heightCm = cm }
                                }
                            }
                    } else {
                        persField($heightFtText, width: 30.6, digits: true)
                            .onChange(of: heightFtText) { _, _ in commitFtIn() }
                        persUnit("′")
                        persField($heightInText, width: 36, digits: true)
                            .onChange(of: heightInText) { _, _ in commitFtIn() }
                        persUnit("″")
                    }
                    SegmentedGlassPicker(
                        options: [(.cm, "cm"), (.ft, "ft")],
                        selection: Binding(
                            get: { store.profile.resolvedHeightUnit },
                            set: { u in
                                store.updateProfile { $0.heightUnit = u }
                                loadPersonalFields()
                            }
                        ),
                        palette: palette,
                        compact: true
                    )
                    .frame(width: 70.2)
                }
            }
            HevyDivider(palette: palette)

            HevyRowLabel(palette: palette, icon: "scalemass.fill", tint: TileColor.orange, title: "Body weight") {
                HStack(spacing: 3.6) {
                    persField($weightText, width: 50.4, digits: false)
                        .onChange(of: weightText) { _, val in
                            if let v = Double(val.replacingOccurrences(of: ",", with: ".")) {
                                let kg = UnitFormat.fromShown(v, unit: wUnit)
                                if kg >= 25 && kg <= 300 {
                                    store.updateProfile { $0.weightKg = (kg * 10.0).rounded() / 10.0 }
                                }
                            }
                        }
                    persUnit(wUnit.rawValue)
                }
            }
            HevyDivider(palette: palette)

            // One unit for everything: body weight, every lift, volume and charts.
            HevyRowLabel(palette: palette, icon: "dumbbell.fill", tint: TileColor.blue, title: "Weight unit", sub: "Body weight and all lifts") {
                SegmentedGlassPicker(
                    options: [(.kg, "kg"), (.lb, "lbs")],
                    selection: Binding(
                        get: { store.profile.resolvedWeightUnit },
                        set: { u in
                            store.updateProfile { $0.weightUnit = u }
                            loadPersonalFields()
                        }
                    ),
                    palette: palette
                )
                .frame(width: 99)
            }
        }
        .hevyGroup(palette, cornerRadius: HevyMetrics.radius)
    }

    private func loadPersonalFields() {
        ageText = store.profile.age.map(String.init) ?? ""
        if let cm = store.profile.heightCm {
            heightCmText = UnitFormat.fmtNum(cm)
            let fi = UnitFormat.cmToFtIn(cm)
            heightFtText = "\(fi.ft)"
            heightInText = "\(fi.inch)"
        }
        if let kg = store.profile.weightKg {
            let shown = UnitFormat.toShown(kg, unit: store.profile.resolvedWeightUnit)
            weightText = shown == floor(shown) ? "\(Int(shown))" : "\(shown)"
        }
    }

    private func commitAge() {
        if let n = Int(ageText), n >= 10 && n <= 100 {
            store.updateProfile { $0.age = n }
            syncProfileSilently()
        } else if !ageText.isEmpty {
            store.showToast("Age must be between 10 and 100")
            ageText = store.profile.age.map(String.init) ?? ""
        }
    }

    private func commitFtIn() {
        let ft = Int(heightFtText) ?? 0
        let inch = Int(heightInText) ?? 0
        let cm = UnitFormat.ftInToCm(ft: ft, inch: inch)
        if cm >= 100 && cm <= 250 {
            store.updateProfile { $0.heightCm = cm }
        }
    }

    private func syncProfileSilently() {
        let snap = store.profile
        Task { try? await CloudBackupService.shared.syncProfile(snap) }
    }

    private func copyRecoveryCode() {
        guard let code = store.profile.recoveryCode, !code.isEmpty else {
            store.showToast("Your code appears after the first cloud backup…")
            Task { await store.runCloudBackup() }
            return
        }
        let formatted = RecoveryCodeService.formatCode(code)
        UIPasteboard.general.string = formatted
        Haptics.success()
        store.showToast("Copied. Keep it somewhere safe, like your notes")
    }

    private func handleJSONImport(_ result: Result<URL, Error>) {
        switch result {
        case .success(let url):
            let accessed = url.startAccessingSecurityScopedResource()
            defer { if accessed { url.stopAccessingSecurityScopedResource() } }
            do {
                let data = try Data(contentsOf: url)
                let parsed = try DataExporter.parseBackupJSON(data)
                store.confirm("Replace all local data with this backup (\(UnitFormat.plural(parsed.sessions.count, "session")))?", okTitle: "Replace", destructive: true) {
                    store.importData(parsed)
                    Haptics.success()
                    store.showToast("Backup restored")
                }
            } catch {
                store.showToast("Not a valid HEVY backup file")
            }
        case .failure:
            break
        }
    }
}
