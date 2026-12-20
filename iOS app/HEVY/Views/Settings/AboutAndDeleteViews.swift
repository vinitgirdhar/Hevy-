import SwiftUI
import UIKit

public struct AboutView: View {
    @Environment(AppStore.self) private var store
    public let palette: AppPalette

    @State private var accountId: String? = nil

    public var body: some View {
        let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "5.1.1"
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "511"

        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(spacing: 19.8) {
                    VStack(spacing: 10.8) {
                        LogoMarkView(size: 82.8, isDark: palette.isDark)
                        Text("HEVY")
                            .font(.system(size: 25.2, weight: .heavy, design: .rounded))
                            .foregroundStyle(palette.text)
                        Text("Version \(ver) Build \(build)")
                            .font(.system(size: 12.6))
                            .foregroundStyle(palette.text2)
                    }
                    .padding(.top, 18)

                    VStack(spacing: 0) {
                        Button {
                            guard let id = accountId else { return }
                            UIPasteboard.general.string = id
                            Haptics.success()
                            store.showToast("Account ID copied")
                        } label: {
                            HStack(spacing: 10.8) {
                                SettingsTileIcon(systemName: "icloud.fill", color: TileColor.blue)
                                VStack(alignment: .leading, spacing: 1.8) {
                                    Text("Account ID")
                                        .font(.system(size: 14.4, weight: .medium))
                                        .foregroundStyle(palette.text)
                                    if accountId == nil {
                                        Text("Created the first time you’re online")
                                            .font(.system(size: 10.8))
                                            .foregroundStyle(palette.text2)
                                    }
                                }
                                Spacer()
                                Text(accountId.map { String($0.prefix(8)) + "…" } ?? "—")
                                    .font(.system(size: 12.6, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(palette.text2)
                            }
                            .padding(12.6)
                        }
                        .buttonStyle(.hevyPress)

                        Divider().overlay(palette.sep)

                        Button {
                            Haptics.tap()
                            Task {
                                await store.runCloudBackup()
                                accountId = await CloudBackupService.shared.currentUserId()
                                store.showToast("Cloud backup synced")
                            }
                        } label: {
                            HStack(spacing: 10.8) {
                                SettingsTileIcon(systemName: "arrow.clockwise", color: TileColor.green)
                                VStack(alignment: .leading, spacing: 1.8) {
                                    Text("Sync cloud backup now")
                                        .font(.system(size: 14.4, weight: .medium))
                                        .foregroundStyle(palette.text)
                                    Text("Uploads your latest workouts and settings")
                                        .font(.system(size: 10.8))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer()
                            }
                            .padding(12.6)
                        }
                        .buttonStyle(.hevyPress)
                    }
                    .hevyGroup(palette)

                    if accountId != nil {
                        Text("Tap the ID to copy it")
                            .font(.system(size: 11.7))
                            .foregroundStyle(palette.text3)
                    }

                    Text("Made for lifting. Your workouts stay on your phone and are backed up privately.")
                        .font(.system(size: 12.6))
                        .foregroundStyle(palette.text2)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 21.6)
                }
                .padding(16)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task {
            accountId = await CloudBackupService.shared.currentUserId()
        }
    }
}

public struct DeleteAccountView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    @State private var confirmText: String = ""
    @State private var busy: Bool = false

    public var body: some View {
        let customCount = store.exercises.filter(\.isCustom).count
        let canDelete = confirmText.trimmingCharacters(in: .whitespacesAndNewlines).uppercased() == "DELETE"

        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(spacing: 18) {
                    SettingsTileIcon(systemName: "exclamationmark.shield.fill", color: TileColor.red, size: 52.2)
                        .padding(.top, 10.8)

                    VStack(spacing: 7.2) {
                        Text("This can’t be undone")
                            .font(.system(size: 23.4, weight: .heavy))
                            .foregroundStyle(palette.text)
                        Text("Deleting your account permanently removes your profile, \(UnitFormat.plural(store.sessions.count, "session")), \(UnitFormat.plural(store.routines.count, "workout")), and \(UnitFormat.plural(customCount, "custom exercise")) from this phone and the cloud.")
                            .font(.system(size: 13.5))
                            .foregroundStyle(palette.text2)
                            .multilineTextAlignment(.center)
                    }

                    VStack(spacing: 0) {
                        NavigationLink {
                            ExportDataView(initialFormat: .json, palette: palette)
                        } label: {
                            HStack(spacing: 10.8) {
                                SettingsTileIcon(systemName: "doc.zipper", color: TileColor.blue)
                                VStack(alignment: .leading, spacing: 1.8) {
                                    Text("Export a backup first")
                                        .font(.system(size: 14.4, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                    Text("Recommended")
                                        .font(.system(size: 10.8, weight: .semibold))
                                        .foregroundStyle(palette.good)
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .foregroundStyle(palette.text3)
                            }
                            .padding(12.6)
                        }
                        .buttonStyle(.hevyPress)

                        Divider().overlay(palette.sep)

                        NavigationLink {
                            ExportDataView(initialFormat: .csv, palette: palette)
                        } label: {
                            HStack(spacing: 10.8) {
                                SettingsTileIcon(systemName: "tablecells", color: TileColor.mint)
                                Text("Export sessions (CSV)")
                                    .font(.system(size: 14.4, weight: .medium))
                                    .foregroundStyle(palette.text)
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .foregroundStyle(palette.text3)
                            }
                            .padding(12.6)
                        }
                        .buttonStyle(.hevyPress)
                    }
                    .hevyGroup(palette)

                    VStack(alignment: .leading, spacing: 7.2) {
                        Text("Type DELETE to continue")
                            .font(.system(size: 12.6, weight: .semibold))
                            .foregroundStyle(palette.text2)
                        TextField("DELETE", text: $confirmText)
                            .textInputAutocapitalization(.characters)
                            .autocorrectionDisabled()
                            .font(.system(size: 16.2, weight: .bold, design: .monospaced))
                            .foregroundStyle(palette.text)
                            .padding(12.6)
                            .background(RoundedRectangle(cornerRadius: 12.6, style: .continuous).fill(palette.surface2))
                    }
                    .hevyCard(palette)

                    Button {
                        store.confirm("Last check: your account, workouts and history will be gone for good.", okTitle: "Delete my account", destructive: true) {
                            busy = true
                            Task {
                                do {
                                    try await store.deleteAccountEverywhere()
                                    busy = false
                                    router.clearAllAndGo(tab: .sets)
                                    dismiss()
                                } catch {
                                    busy = false
                                    store.showToast(error.localizedDescription)
                                }
                            }
                        }
                    } label: {
                        Text(busy ? "Deleting…" : "Delete account")
                            .font(.system(size: 15.3, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(maxWidth: .infinity)
                            .frame(height: 46.8)
                            .background(Capsule().fill(palette.bad))
                            .opacity(canDelete && !busy ? 1 : 0.4)
                    }
                    .buttonStyle(.hevyPress)
                    .disabled(!canDelete || busy)
                }
                .padding(16)
            }
        }
        .navigationTitle("Delete account")
        .navigationBarTitleDisplayMode(.inline)
    }
}
