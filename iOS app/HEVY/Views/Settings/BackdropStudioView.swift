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

            VStack(spacing: 19.8) {
                Spacer(minLength: 16)

                // Hero label + mood
                VStack(spacing: 5.4) {
                    Text(activeOption.label)
                        .font(.system(size: 41.4, weight: .heavy))
                        .foregroundStyle(previewPalette.text)
                    Text(activeOption.mood)
                        .font(.system(size: 14.4, weight: .medium))
                        .foregroundStyle(previewPalette.text2)
                }

                // Sample workout card previewing readability & matched accent
                VStack(alignment: .leading, spacing: 10.8) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2.7) {
                            Text("Bench Press")
                                .font(.system(size: 17.1, weight: .bold))
                                .foregroundStyle(previewPalette.accentText)
                            Text("Set 3 of 4 · 60 kg × 8")
                                .font(.system(size: 12.6, weight: .medium))
                                .foregroundStyle(previewPalette.text2)
                        }
                        Spacer()
                        Image(systemName: "checkmark")
                            .font(.system(size: 13.5, weight: .heavy))
                            .foregroundStyle(previewPalette.onAccent)
                            .frame(width: 32.4, height: 32.4)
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
                    .frame(height: 5.4)
                }
                .hevyCard(previewPalette, cornerRadius: 21.6, padding: 18)
                .padding(.horizontal, 18)

                Spacer()

                // Horizontal Orb Rail + CTA Dock
                VStack(spacing: 16.2) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 12.6) {
                            ForEach(options) { opt in
                                let on = opt.preset?.id == selectedId
                                Button {
                                    Haptics.tick()
                                    withAnimation(.spring(duration: 0.35)) {
                                        selectedId = opt.preset?.id
                                    }
                                } label: {
                                    VStack(spacing: 5.4) {
                                        ZStack {
                                            if let bd = opt.preset {
                                                Circle()
                                                    .fill(LinearGradient(colors: bd.colors, startPoint: .topLeading, endPoint: .bottomTrailing))
                                            } else {
                                                Circle().fill(palette.surface2)
                                                Image(systemName: "circle.slash")
                                                    .font(.system(size: 16.2))
                                                    .foregroundStyle(palette.text2)
                                            }
                                        }
                                        .frame(width: on ? 56 : 48, height: on ? 56 : 48)
                                        .overlay(
                                            Circle()
                                                .strokeBorder(on ? previewPalette.accentColor : Color.white.opacity(0.2), lineWidth: on ? 3 : 1)
                                        )
                                        Text(opt.label)
                                            .font(.system(size: 9.9, weight: on ? .bold : .medium))
                                            .foregroundStyle(on ? previewPalette.text : previewPalette.text2)
                                    }
                                    .frame(width: 57.6)
                                }
                                .buttonStyle(.hevyPress)
                            }
                        }
                        .padding(.horizontal, 18)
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
                    .padding(.horizontal, 18)
                }
                .padding(.bottom, 16.2)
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
