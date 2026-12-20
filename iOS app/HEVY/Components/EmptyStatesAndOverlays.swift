import SwiftUI
import UIKit

// MARK: - Animated Boot Splash

public struct BootSplashView: View {
    public let isDark: Bool
    public let onDone: () -> Void

    @State private var exiting = false

    public var body: some View {
        ZStack {
            (isDark ? Color.black : Color(hex: "#f2f2f7")).ignoresSafeArea()
            VStack(spacing: 20) {
                LogoMarkView(size: 112, isDark: isDark, animated: true)
                Text("HEVY")
                    .font(.system(size: 22, weight: .heavy, design: .rounded))
                    .tracking(4)
                    .foregroundStyle(isDark ? Color.white.opacity(0.9) : Color.black.opacity(0.85))
            }
            .scaleEffect(exiting ? 1.06 : 1.0)
            .opacity(exiting ? 0 : 1)
        }
        .contentShape(Rectangle())
        .onTapGesture { finish() }
        .task {
            try? await Task.sleep(nanoseconds: 1_100_000_000)
            finish()
        }
    }

    private func finish() {
        guard !exiting else { return }
        withAnimation(.easeOut(duration: 0.35)) { exiting = true }
        Task {
            try? await Task.sleep(nanoseconds: 350_000_000)
            onDone()
        }
    }
}

// MARK: - Empty States

public struct EmptySetsView: View {
    public let title: String
    public let subtitle: String
    public let palette: AppPalette

    public var body: some View {
        VStack(spacing: 14) {
            ZStack {
                Circle()
                    .fill(palette.accentSoft)
                    .frame(width: 84, height: 84)
                Image(systemName: "dumbbell.fill")
                    .font(.system(size: 34, weight: .semibold))
                    .foregroundStyle(palette.accentText)
            }
            Text(title)
                .font(.system(size: 24, weight: .bold))
                .foregroundStyle(palette.text)
            Text(subtitle)
                .font(.system(size: 15))
                .foregroundStyle(palette.text2)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 48)
        .padding(.horizontal, 24)
    }
}

public struct EmptySessionsView: View {
    public let title: String
    public let subtitle: String
    public let palette: AppPalette

    public var body: some View {
        VStack(spacing: 14) {
            ZStack {
                Circle()
                    .fill(palette.accentSoft)
                    .frame(width: 84, height: 84)
                Image(systemName: "stopwatch.fill")
                    .font(.system(size: 36, weight: .semibold))
                    .foregroundStyle(palette.accentText)
            }
            Text(title)
                .font(.system(size: 24, weight: .bold))
                .foregroundStyle(palette.text)
            Text(subtitle)
                .font(.system(size: 15))
                .foregroundStyle(palette.text2)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 52)
        .padding(.horizontal, 24)
    }
}

// MARK: - What's New Sheet

public struct WhatsNewSheetView: View {
    public let palette: AppPalette
    public let onDismiss: () -> Void

    public var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            VStack(alignment: .leading, spacing: 6) {
                Text("WHAT’S NEW")
                    .font(.system(size: 12, weight: .heavy))
                    .tracking(1.4)
                    .foregroundStyle(palette.accentText)
                Text("HEVY for iOS 26")
                    .font(.system(size: 28, weight: .heavy))
                    .foregroundStyle(palette.text)
            }

            VStack(alignment: .leading, spacing: 18) {
                featureRow(
                    icon: "sparkles",
                    tint: palette.accentColor,
                    title: "Liquid Glass Design",
                    sub: "Native iOS 26 translucent controls, dynamic wallpapers, vivid & matte finishes, and tactile haptics."
                )
                featureRow(
                    icon: "icloud.and.arrow.down.fill",
                    tint: TileColor.blue,
                    title: "Cloud Backup & Recovery Codes",
                    sub: "Transfer your workouts between web and iPhone anytime with your 16-character private code."
                )
                featureRow(
                    icon: "figure.stand",
                    tint: TileColor.green,
                    title: "Smart Recovery & Progression",
                    sub: "Interactive muscle freshness map, double-progression suggestions, drop sets, and supersets."
                )
            }

            AccentPillButton(title: "Continue", palette: palette) {
                onDismiss()
            }
            .padding(.top, 6)
        }
        .padding(24)
        .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(palette.surfaceSolid))
        .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).strokeBorder(palette.sep, lineWidth: 0.5))
        .padding(.horizontal, 20)
    }

    private func featureRow(icon: String, tint: Color, title: String, sub: String) -> some View {
        HStack(alignment: .top, spacing: 14) {
            SettingsTileIcon(systemName: icon, color: tint, foreground: tint == palette.accentColor ? palette.onAccent : .white, size: 38)
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(palette.text)
                Text(sub)
                    .font(.system(size: 14))
                    .foregroundStyle(palette.text2)
            }
        }
    }
}

// MARK: - Urgent Recovery Code Alert (10-second countdown lock)

public struct RecoveryAlertSheetView: View {
    public let code: String
    public let palette: AppPalette
    public let onCopy: () -> Void
    public let onAcknowledge: () -> Void

    @State private var remaining: Int = 10

    public var body: some View {
        let formatted = RecoveryCodeService.formatCode(code)
        let urgentRed = Color(hex: "#ff3b47")

        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 8) {
                Circle().fill(urgentRed).frame(width: 8, height: 8)
                Text("IMPORTANT")
                    .font(.system(size: 12, weight: .heavy))
                    .tracking(1.4)
                    .foregroundStyle(urgentRed)
            }

            Text("Save your recovery code")
                .font(.system(size: 26, weight: .heavy))
                .foregroundStyle(palette.text)

            Text("There is no email or password in HEVY. This 16-character code is the only way to restore your workouts if you switch phones or reinstall.")
                .font(.system(size: 15))
                .foregroundStyle(palette.text2)

            Button {
                UIPasteboard.general.string = formatted
                Haptics.success()
                onCopy()
            } label: {
                HStack {
                    Text(formatted)
                        .font(.system(size: 18, weight: .bold, design: .monospaced))
                        .foregroundStyle(palette.text)
                    Spacer()
                    Image(systemName: "doc.on.doc.fill")
                        .foregroundStyle(urgentRed)
                }
                .padding(16)
                .background(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .fill(urgentRed.opacity(0.1))
                        .overlay(
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .strokeBorder(urgentRed.opacity(0.6), style: StrokeStyle(lineWidth: 1.5, dash: [6, 4]))
                        )
                )
            }
            .buttonStyle(.plain)

            Button {
                Haptics.tap()
                onAcknowledge()
            } label: {
                Text(remaining > 0 ? "Read this first · \(remaining)s" : "I’ve saved my code")
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .frame(height: 52)
                    .background(Capsule().fill(urgentRed))
                    .opacity(remaining > 0 ? 0.55 : 1)
            }
            .buttonStyle(.plain)
            .disabled(remaining > 0)
        }
        .padding(24)
        .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(palette.surfaceSolid))
        .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).strokeBorder(urgentRed.opacity(0.45), lineWidth: 1.5))
        .shadow(color: urgentRed.opacity(0.25), radius: 28)
        .padding(.horizontal, 20)
        .task {
            while remaining > 0 {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                remaining -= 1
            }
        }
    }
}

// MARK: - Restore from Cloud Backup Sheet

public struct RestoreCloudSheetView: View {
    @Environment(AppStore.self) private var store
    public let palette: AppPalette
    public let onDismiss: () -> Void

    @State private var rawCode: String = ""
    @State private var busy: Bool = false
    @State private var errorMsg: String? = nil

    public var body: some View {
        let normalized = RecoveryCodeService.normalizeCode(rawCode)

        VStack(alignment: .leading, spacing: 18) {
            HStack {
                SettingsTileIcon(systemName: "icloud.and.arrow.down.fill", color: TileColor.blue, size: 38)
                Spacer()
                Button {
                    onDismiss()
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(palette.text2)
                        .frame(width: 32, height: 32)
                        .glassEffect(.regular.interactive(), in: .circle)
                }
                .buttonStyle(.plain)
            }

            Text("Restore from cloud")
                .font(.system(size: 26, weight: .heavy))
                .foregroundStyle(palette.text)

            Text("Enter the 16-character recovery code from your other phone or HEVY web app.")
                .font(.system(size: 15))
                .foregroundStyle(palette.text2)

            TextField("XXXX-XXXX-XXXX-XXXX", text: $rawCode)
                .font(.system(size: 18, weight: .bold, design: .monospaced))
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                .padding(14)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(palette.surface2))
                .onChange(of: rawCode) { _, val in
                    let clean = String(RecoveryCodeService.normalizeCode(val).prefix(16))
                    let formatted = RecoveryCodeService.formatCode(clean)
                    if formatted != val { rawCode = formatted }
                    errorMsg = nil
                }

            if let errorMsg {
                Text(errorMsg)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(palette.bad)
            }

            AccentPillButton(
                title: busy ? "Restoring…" : "Restore backup",
                palette: palette,
                disabled: busy || normalized.count != 16
            ) {
                performRestore(code: normalized)
            }
        }
        .padding(24)
        .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(palette.surfaceSolid))
        .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).strokeBorder(palette.sep, lineWidth: 0.5))
        .padding(.horizontal, 20)
    }

    private func performRestore(code: String) {
        busy = true
        errorMsg = nil
        Task {
            do {
                let restored = try await CloudBackupService.shared.fetchBackupByCode(code)
                let hasLocal = !store.sessions.isEmpty || !store.routines.isEmpty
                busy = false
                if hasLocal {
                    let summary = "\(UnitFormat.plural(restored.sessions.count, "session")) and \(UnitFormat.plural(restored.routines.count, "workout"))"
                    onDismiss()
                    store.confirm("Replace everything on this phone with \(summary) from the cloud?", okTitle: "Replace", destructive: true) {
                        store.markWhatsNewSeen()
                        store.importData(restored)
                        Haptics.success()
                        store.showToast("Backup restored from cloud")
                    }
                } else {
                    store.markWhatsNewSeen()
                    store.importData(restored)
                    Haptics.success()
                    store.showToast("Backup restored from cloud")
                    onDismiss()
                }
            } catch {
                busy = false
                errorMsg = error.localizedDescription
            }
        }
    }
}
