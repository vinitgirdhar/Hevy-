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
        let currentBackdrop = Backdrops.find(store.profile.backdrop)
        let activeHex = ThemeEngine.activeAccent(for: store.profile).hex

        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        // Profile Card -> Account
                        NavigationLink {
                            AccountView(palette: palette)
                        } label: {
                            HStack(spacing: 14) {
                                AvatarCircleView(profile: store.profile, palette: palette, size: 60)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(store.profile.name)
                                        .font(.system(size: 20, weight: .bold))
                                        .foregroundStyle(palette.text)
                                    Text("Edit name and profile photo")
                                        .font(.system(size: 13))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(palette.text3)
                            }
                            .hevyCard(palette)
                        }
                        .buttonStyle(.plain)

                        // Personal Section
                        sectionLabel("Personal")
                        personalCard

                        // Appearance Section
                        sectionLabel("Appearance")
                        VStack(alignment: .leading, spacing: 16) {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Theme")
                                    .font(.system(size: 14, weight: .semibold))
                                    .foregroundStyle(palette.text2)
                                SegmentedGlassPicker(
                                    options: [(.dark, "Dark"), (.light, "Light"), (.system, "System")],
                                    selection: Binding(
                                        get: { store.profile.theme },
                                        set: { t in store.updateProfile { $0.theme = t } }
                                    ),
                                    palette: palette
                                )
                            }

                            if currentBackdrop == nil {
                                VStack(alignment: .leading, spacing: 8) {
                                    Text("Accent")
                                        .font(.system(size: 14, weight: .semibold))
                                        .foregroundStyle(palette.text2)
                                    HueSliderView(currentHex: activeHex, palette: palette) { hex in
                                        store.updateProfile { $0.accentHex = hex }
                                    }
                                }
                            }

                            VStack(alignment: .leading, spacing: 8) {
                                Text("Finish")
                                    .font(.system(size: 14, weight: .semibold))
                                    .foregroundStyle(palette.text2)
                                SegmentedGlassPicker(
                                    options: [(.vivid, "Vivid"), (.matte, "Matte")],
                                    selection: Binding(
                                        get: { store.profile.resolvedFinish },
                                        set: { f in store.updateProfile { $0.finish = f } }
                                    ),
                                    palette: palette
                                )
                            }

                            Divider().overlay(palette.sep)

                            NavigationLink {
                                BackdropStudioView(palette: palette)
                            } label: {
                                HStack(spacing: 12) {
                                    Circle()
                                        .fill(
                                            currentBackdrop.map { bd in
                                                AnyShapeStyle(LinearGradient(colors: bd.colors, startPoint: .topLeading, endPoint: .bottomTrailing))
                                            } ?? AnyShapeStyle(palette.surface3)
                                        )
                                        .frame(width: 30, height: 30)
                                        .overlay(Circle().strokeBorder(palette.sep, lineWidth: 1))
                                    Text("Background")
                                        .font(.system(size: 16, weight: .medium))
                                        .foregroundStyle(palette.text)
                                    Spacer()
                                    Text(currentBackdrop?.label ?? "Plain")
                                        .font(.system(size: 15))
                                        .foregroundStyle(palette.text2)
                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundStyle(palette.text3)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                        .hevyCard(palette)

                        // Training Section
                        sectionLabel("Training")
                        VStack(spacing: 0) {
                            HStack(spacing: 12) {
                                SettingsTileIcon(systemName: "flame.fill", color: TileColor.orange)
                                Text("Weekly streak goal")
                                    .font(.system(size: 16, weight: .medium))
                                    .foregroundStyle(palette.text)
                                Spacer()
                                HevyStepper(
                                    value: Binding(
                                        get: { store.profile.weeklyGoal },
                                        set: { g in store.updateProfile { $0.weeklyGoal = g } }
                                    ),
                                    range: 1...7,
                                    palette: palette
                                )
                            }
                            .padding(14)

                            Divider().overlay(palette.sep)

                            HStack(spacing: 12) {
                                SettingsTileIcon(systemName: "timer", color: TileColor.green)
                                Text("Rest timer")
                                    .font(.system(size: 16, weight: .medium))
                                    .foregroundStyle(palette.text)
                                Spacer()
                                Picker("", selection: Binding(
                                    get: { store.profile.restSeconds },
                                    set: { sec in
                                        Haptics.tap()
                                        store.updateProfile { $0.restSeconds = sec }
                                    }
                                )) {
                                    ForEach(restChoices, id: \.0) { val, lbl in
                                        Text(lbl).tag(val)
                                    }
                                }
                                .tint(palette.accentText)
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)

                            Divider().overlay(palette.sep)

                            HStack(spacing: 12) {
                                SettingsTileIcon(systemName: "moon.fill", color: TileColor.indigo)
                                Text("Workout screensaver")
                                    .font(.system(size: 16, weight: .medium))
                                    .foregroundStyle(palette.text)
                                Spacer()
                                Picker("", selection: Binding(
                                    get: { store.profile.resolvedIdleSeconds },
                                    set: { sec in
                                        Haptics.tap()
                                        store.updateProfile { $0.idleSeconds = sec }
                                    }
                                )) {
                                    ForEach(idleChoices, id: \.0) { val, lbl in
                                        Text(lbl).tag(val)
                                    }
                                }
                                .tint(palette.accentText)
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                        }
                        .hevyGroup(palette)

                        // AI Coach Section
                        sectionLabel("AI Coach")
                        VStack(spacing: 0) {
                            Button {
                                Haptics.tap()
                                dismiss()
                                Task {
                                    try? await Task.sleep(nanoseconds: 250_000_000)
                                    router.present(.aiCoach)
                                }
                            } label: {
                                navRowLabel(icon: "sparkles", color: TileColor.violet, title: "Send data to AI", trailing: nil)
                            }
                            .buttonStyle(.plain)
                        }
                        .hevyGroup(palette)

                        // Data Section
                        sectionLabel("Data")
                        VStack(spacing: 0) {
                            NavigationLink {
                                ExportDataView(initialFormat: .json, palette: palette)
                            } label: {
                                navRowLabel(icon: "doc.zipper", color: TileColor.blue, title: "Export dataset", trailing: "JSON")
                            }
                            .buttonStyle(.plain)
                            Divider().overlay(palette.sep)

                            NavigationLink {
                                ExportDataView(initialFormat: .csv, palette: palette)
                            } label: {
                                navRowLabel(icon: "tablecells", color: TileColor.mint, title: "Export session data", trailing: "\(store.sessions.count)")
                            }
                            .buttonStyle(.plain)
                            Divider().overlay(palette.sep)

                            NavigationLink {
                                ImportWorkoutsView(palette: palette)
                            } label: {
                                navRowLabel(icon: "square.and.arrow.down", color: TileColor.green, title: "Import from other apps", trailing: "CSV")
                            }
                            .buttonStyle(.plain)
                            Divider().overlay(palette.sep)

                            Button {
                                Haptics.tap()
                                showJSONImporter = true
                            } label: {
                                navRowLabel(icon: "arrow.counterclockwise.circle.fill", color: TileColor.cyan, title: "Import backup", trailing: "JSON")
                            }
                            .buttonStyle(.plain)

                            if CloudBackupService.shared.isConfigured {
                                Divider().overlay(palette.sep)
                                Button {
                                    copyRecoveryCode()
                                } label: {
                                    navRowLabel(
                                        icon: "key.fill",
                                        color: TileColor.yellow,
                                        title: "Recovery code",
                                        trailing: store.profile.recoveryCode.map { String(RecoveryCodeService.formatCode($0).prefix(9)) + "…" } ?? "Pending"
                                    )
                                }
                                .buttonStyle(.plain)

                                Divider().overlay(palette.sep)
                                Button {
                                    Haptics.tap()
                                    dismiss()
                                    store.showRestoreSheet = true
                                } label: {
                                    navRowLabel(icon: "icloud.and.arrow.down.fill", color: TileColor.blue, title: "Restore from cloud", trailing: nil)
                                }
                                .buttonStyle(.plain)
                            }

                            Divider().overlay(palette.sep)
                            NavigationLink {
                                DeleteAccountView(palette: palette)
                            } label: {
                                HStack(spacing: 12) {
                                    SettingsTileIcon(systemName: "trash.fill", color: TileColor.red)
                                    Text("Delete account")
                                        .font(.system(size: 16, weight: .semibold))
                                        .foregroundStyle(palette.bad)
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundStyle(palette.text3)
                                }
                                .padding(14)
                            }
                            .buttonStyle(.plain)
                        }
                        .hevyGroup(palette)

                        // More Section
                        sectionLabel("More")
                        VStack(spacing: 0) {
                            NavigationLink {
                                AboutView(palette: palette)
                            } label: {
                                let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "5.1.1"
                                navRowLabel(icon: "info.circle.fill", color: TileColor.gray, title: "About HEVY", trailing: "v\(ver)")
                            }
                            .buttonStyle(.plain)
                        }
                        .hevyGroup(palette)

                        // Footer
                        VStack(spacing: 10) {
                            LogoMarkView(size: 48, isDark: palette.isDark)
                            Text("HEVY")
                                .font(.system(size: 14, weight: .heavy, design: .rounded))
                                .tracking(2.5)
                                .foregroundStyle(palette.text3)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                    }
                    .padding(16)
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                        .fontWeight(.semibold)
                        .foregroundStyle(palette.accentText)
                }
            }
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

    private var personalCard: some View {
        let wUnit = store.profile.resolvedWeightUnit
        let hUnit = store.profile.resolvedHeightUnit

        return VStack(spacing: 0) {
            // Gender / Body model
            HStack(spacing: 12) {
                SettingsTileIcon(systemName: "figure.stand", color: TileColor.indigo)
                Text("Gender")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(palette.text)
                Spacer()
                SegmentedGlassPicker(
                    options: [(.male, "Male"), (.female, "Female")],
                    selection: Binding(
                        get: { store.profile.bodyModel },
                        set: { bm in
                            store.updateProfile { $0.bodyModel = bm }
                            syncProfileSilently()
                        }
                    ),
                    palette: palette,
                    compact: true
                )
                .frame(width: 150)
            }
            .padding(14)

            Divider().overlay(palette.sep)

            // Age
            HStack(spacing: 12) {
                SettingsTileIcon(systemName: "birthday.cake.fill", color: TileColor.pink)
                Text("Age")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(palette.text)
                Spacer()
                TextField("—", text: $ageText)
                    .keyboardType(.numberPad)
                    .multilineTextAlignment(.trailing)
                    .font(.system(size: 16, weight: .semibold).monospacedDigit())
                    .foregroundStyle(palette.text)
                    .frame(width: 64)
                    .onSubmit { commitAge() }
                    .onChange(of: ageText) { _, val in
                        if let n = Int(val), n >= 10 && n <= 100 {
                            store.updateProfile { $0.age = n }
                        }
                    }
                Text("yrs")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.text2)
            }
            .padding(14)

            Divider().overlay(palette.sep)

            // Height
            HStack(spacing: 10) {
                SettingsTileIcon(systemName: "ruler.fill", color: TileColor.mint)
                Text("Height")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(palette.text)
                Spacer()
                if hUnit == .cm {
                    TextField("—", text: $heightCmText)
                        .keyboardType(.decimalPad)
                        .multilineTextAlignment(.trailing)
                        .font(.system(size: 16, weight: .semibold).monospacedDigit())
                        .foregroundStyle(palette.text)
                        .frame(width: 60)
                        .onChange(of: heightCmText) { _, val in
                            if let cm = Double(val.replacingOccurrences(of: ",", with: ".")), cm >= 100 && cm <= 250 {
                                store.updateProfile { $0.heightCm = cm }
                            }
                        }
                } else {
                    HStack(spacing: 4) {
                        TextField("5", text: $heightFtText)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                            .font(.system(size: 16, weight: .semibold).monospacedDigit())
                            .frame(width: 30)
                            .onChange(of: heightFtText) { _, _ in commitFtIn() }
                        Text("′").foregroundStyle(palette.text2)
                        TextField("10", text: $heightInText)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                            .font(.system(size: 16, weight: .semibold).monospacedDigit())
                            .frame(width: 30)
                            .onChange(of: heightInText) { _, _ in commitFtIn() }
                        Text("″").foregroundStyle(palette.text2)
                    }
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
                .frame(width: 92)
            }
            .padding(14)

            Divider().overlay(palette.sep)

            // Body weight
            HStack(spacing: 12) {
                SettingsTileIcon(systemName: "scalemass.fill", color: TileColor.orange)
                Text("Body weight")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(palette.text)
                Spacer()
                TextField("—", text: $weightText)
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing)
                    .font(.system(size: 16, weight: .semibold).monospacedDigit())
                    .foregroundStyle(palette.text)
                    .frame(width: 72)
                    .onChange(of: weightText) { _, val in
                        if let v = Double(val.replacingOccurrences(of: ",", with: ".")) {
                            let kg = UnitFormat.fromShown(v, unit: wUnit)
                            if kg >= 25 && kg <= 300 {
                                store.updateProfile { $0.weightKg = (kg * 10.0).rounded() / 10.0 }
                            }
                        }
                    }
                Text(wUnit.rawValue)
                    .font(.system(size: 14))
                    .foregroundStyle(palette.text2)
            }
            .padding(14)

            Divider().overlay(palette.sep)

            // Weight unit
            HStack(spacing: 12) {
                SettingsTileIcon(systemName: "scalemass", color: TileColor.blue)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Weight unit")
                        .font(.system(size: 16, weight: .medium))
                        .foregroundStyle(palette.text)
                    Text("Body weight and all lifts")
                        .font(.system(size: 12))
                        .foregroundStyle(palette.text2)
                }
                Spacer()
                SegmentedGlassPicker(
                    options: [(.kg, "kg"), (.lb, "lbs")],
                    selection: Binding(
                        get: { store.profile.resolvedWeightUnit },
                        set: { u in
                            store.updateProfile { $0.weightUnit = u }
                            loadPersonalFields()
                        }
                    ),
                    palette: palette,
                    compact: true
                )
                .frame(width: 120)
            }
            .padding(14)
        }
        .hevyGroup(palette)
    }

    private func sectionLabel(_ title: String) -> some View {
        Text(title)
            .font(.system(size: 14, weight: .semibold))
            .foregroundStyle(palette.text2)
            .padding(.horizontal, 4)
            .padding(.bottom, -10)
    }

    private func navRowLabel(icon: String, color: Color, title: String, trailing: String?) -> some View {
        HStack(spacing: 12) {
            SettingsTileIcon(systemName: icon, color: color)
            Text(title)
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(palette.text)
            Spacer()
            if let trailing {
                Text(trailing)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(palette.text2)
            }
            Image(systemName: "chevron.right")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(palette.text3)
        }
        .padding(14)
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
