import SwiftUI

public struct BackdropStudioView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    @State private var selectedId: String? = nil
    @State private var initialized: Bool = false

    private struct StudioOption: Identifiable {
        let id: String
        let preset: BackdropPreset?
        var label: String { preset?.label ?? "Plain" }
        var mood: String { preset?.mood ?? "Clean, zero distractions" }
    }

    private var options: [StudioOption] {
        [StudioOption(id: "__plain__", preset: nil)] + Backdrops.all.map { StudioOption(id: $0.id, preset: $0) }
    }

    private var activeOption: StudioOption {
        options.first(where: { $0.preset?.id == selectedId }) ?? options[0]
    }

    public var body: some View {
        let previewProfile: Profile = {
            var p = store.profile
            p.backdrop = selectedId
            return p
        }()
        let previewPalette = AppPalette.make(profile: previewProfile, systemScheme: palette.isDark ? .dark : .light)
        let isInUse = store.profile.backdrop == selectedId

        ZStack {
            BackdropBackgroundView(palette: previewPalette)
                .animation(.easeInOut(duration: 0.6), value: selectedId)

            VStack(spacing: 22) {
                Spacer(minLength: 16)

                // Hero label + mood
                VStack(spacing: 6) {
                    Text(activeOption.label)
                        .font(.system(size: 46, weight: .heavy))
                        .foregroundStyle(previewPalette.text)
                    Text(activeOption.mood)
                        .font(.system(size: 16, weight: .medium))
                        .foregroundStyle(previewPalette.text2)
                }

                // Sample workout card previewing readability & matched accent
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Bench Press")
                                .font(.system(size: 19, weight: .bold))
                                .foregroundStyle(previewPalette.accentText)
                            Text("Set 3 of 4 · 60 kg × 8")
                                .font(.system(size: 14, weight: .medium))
                                .foregroundStyle(previewPalette.text2)
                        }
                        Spacer()
                        Image(systemName: "checkmark")
                            .font(.system(size: 15, weight: .heavy))
                            .foregroundStyle(previewPalette.onAccent)
                            .frame(width: 36, height: 36)
                            .background(Circle().fill(previewPalette.accentColor))
                    }
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(previewPalette.surface3)
                            Capsule()
                                .fill(previewPalette.accentColor)
                                .frame(width: geo.size.width * 0.75)
                        }
                    }
                    .frame(height: 6)
                }
                .hevyCard(previewPalette, cornerRadius: 24, padding: 18)
                .padding(.horizontal, 20)

                Spacer()

                // Horizontal Orb Rail + CTA Dock
                VStack(spacing: 18) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 14) {
                            ForEach(options) { opt in
                                let on = opt.preset?.id == selectedId
                                Button {
                                    Haptics.tick()
                                    withAnimation(.spring(duration: 0.35)) {
                                        selectedId = opt.preset?.id
                                    }
                                } label: {
                                    VStack(spacing: 6) {
                                        ZStack {
                                            if let bd = opt.preset {
                                                Circle()
                                                    .fill(LinearGradient(colors: bd.colors, startPoint: .topLeading, endPoint: .bottomTrailing))
                                            } else {
                                                Circle().fill(palette.surface2)
                                                Image(systemName: "circle.slash")
                                                    .font(.system(size: 18))
                                                    .foregroundStyle(palette.text2)
                                            }
                                        }
                                        .frame(width: on ? 56 : 48, height: on ? 56 : 48)
                                        .overlay(
                                            Circle()
                                                .strokeBorder(on ? previewPalette.accentColor : Color.white.opacity(0.2), lineWidth: on ? 3 : 1)
                                        )
                                        Text(opt.label)
                                            .font(.system(size: 11, weight: on ? .bold : .medium))
                                            .foregroundStyle(on ? previewPalette.text : previewPalette.text2)
                                    }
                                    .frame(width: 64)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, 20)
                    }

                    AccentPillButton(
                        title: isInUse ? "✓ In use" : "Use \(activeOption.label)",
                        palette: previewPalette
                    ) {
                        if !isInUse {
                            store.updateProfile { $0.backdrop = selectedId }
                            Haptics.success()
                        }
                        dismiss()
                    }
                    .padding(.horizontal, 20)
                }
                .padding(.bottom, 18)
            }
        }
        .navigationTitle("Background")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            guard !initialized else { return }
            initialized = true
            selectedId = store.profile.backdrop
        }
    }
}
