import SwiftUI
import UIKit

public struct ShareCardsView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    public let target: ShareTarget
    public let palette: AppPalette

    @State private var selectedStyle: CardStyle = .aura
    @State private var stickerInk: StickerInk = .light
    @State private var shareImage: UIImage? = nil
    @State private var showActivity: Bool = false
    @State private var initialized: Bool = false
    @State private var renderCache = CardImageCache()

    private let styleKey = "hevy-card-style"
    private let inkKey = "hevy-sticker-ink"

    private var cardModel: CardModel? {
        switch target {
        case .session(let id):
            guard let s = store.sessions.first(where: { $0.id == id }) else { return nil }
            return ShareCardRenderer.sessionModel(session: s, allSessions: store.sessions, exercises: store.exerciseMap, profile: store.profile)
        case .routine(let id):
            guard let r = store.routines.first(where: { $0.id == id }) else { return nil }
            return ShareCardRenderer.routineModel(routine: r, allSessions: store.sessions, exercises: store.exerciseMap, profile: store.profile)
        case .day(let day, let title):
            return ShareCardRenderer.dayModel(day: day, title: title, allSessions: store.sessions, exercises: store.exerciseMap, profile: store.profile)
        }
    }

    private var cardTheme: CardTheme {
        let accent = palette.accent.hex
        let colors = palette.backdrop?.colorsHex ?? [accent, "#3d8bff", "#9b7bff"]
        return CardTheme(accentHex: accent, colorsHex: colors, ink: stickerInk)
    }

    public var body: some View {
        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                if let model = cardModel {
                    ScrollView {
                        VStack(spacing: 16.2) {
                            // Swipeable carousel of all 6 card styles
                            TabView(selection: $selectedStyle) {
                                ForEach(CardStyle.allCases) { style in
                                    let img = renderCache.image(style: style, model: model, theme: cardTheme)
                                    ZStack {
                                        if style.isSticker {
                                            RoundedRectangle(cornerRadius: 21.6, style: .continuous)
                                                .fill(
                                                    stickerInk == .light
                                                        ? LinearGradient(colors: [Color(hex: "#1c1d24"), Color(hex: "#101116")], startPoint: .topLeading, endPoint: .bottomTrailing)
                                                        : LinearGradient(colors: [Color(hex: "#e5e7eb"), Color(hex: "#cbd5e1")], startPoint: .topLeading, endPoint: .bottomTrailing)
                                                )
                                                .overlay(RoundedRectangle(cornerRadius: 21.6).strokeBorder(palette.sep, lineWidth: 1))
                                        }
                                        Image(uiImage: img)
                                            .resizable()
                                            .scaledToFit()
                                            .padding(style.isSticker ? 18 : 6)
                                    }
                                    .padding(.horizontal, 16.2)
                                    .tag(style)
                                }
                            }
                            .tabViewStyle(.page(indexDisplayMode: .never))
                            .frame(height: 351)
                            .onChange(of: selectedStyle) { _, newStyle in
                                Haptics.tick()
                                UserDefaults.standard.set(newStyle.rawValue, forKey: styleKey)
                            }

                            // Pagination dots
                            HStack(spacing: 7.2) {
                                ForEach(CardStyle.allCases) { style in
                                    Circle()
                                        .fill(selectedStyle == style ? palette.accentColor : palette.text3)
                                        .frame(width: selectedStyle == style ? 9 : 6, height: selectedStyle == style ? 9 : 6)
                                        .onTapGesture {
                                            withAnimation { selectedStyle = style }
                                        }
                                }
                            }

                            VStack(spacing: 2.7) {
                                Text(selectedStyle.label)
                                    .font(.system(size: 18, weight: .bold))
                                    .foregroundStyle(palette.text)
                                Text(selectedStyle.isSticker ? "Sticker · transparent PNG for Instagram & Snapchat stories" : "Card · ready to share anywhere")
                                    .font(.system(size: 11.7))
                                    .foregroundStyle(palette.text2)
                            }

                            if selectedStyle == .radar {
                                SegmentedGlassPicker(
                                    options: [(.light, "White ink"), (.dark, "Black ink")],
                                    selection: $stickerInk,
                                    palette: palette
                                )
                                .padding(.horizontal, 18)
                                .onChange(of: stickerInk) { _, v in
                                    UserDefaults.standard.set(v.rawValue, forKey: inkKey)
                                }
                            }

                            VStack(spacing: 9) {
                                if selectedStyle.isSticker {
                                    AccentPillButton(title: "Copy Sticker", systemImage: "doc.on.doc.fill", palette: palette) {
                                        copyImage(model: model)
                                    }
                                    secondaryActionButton(title: "Share or Save", icon: "square.and.arrow.up") {
                                        openShare(model: model)
                                    }
                                } else {
                                    AccentPillButton(title: "Share Image", systemImage: "square.and.arrow.up", palette: palette) {
                                        openShare(model: model)
                                    }
                                    secondaryActionButton(title: "Copy Image", icon: "doc.on.doc") {
                                        copyImage(model: model)
                                    }
                                }
                            }
                            .padding(.horizontal, 18)

                            Text("Paste a copied sticker straight onto your Instagram or Snapchat story.")
                                .font(.system(size: 10.8))
                                .foregroundStyle(palette.text3)
                                .multilineTextAlignment(.center)
                                .padding(.horizontal, 25.2)
                        }
                        .padding(.vertical, 10.8)
                    }
                } else {
                    Text("Nothing to share")
                        .foregroundStyle(palette.text2)
                }
            }
            .navigationTitle("Share")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
            }
            .sheet(isPresented: $showActivity) {
                if let img = shareImage, let png = img.pngData() {
                    let url = writeTempPNG(png)
                    ActivityShareSheet(items: url != nil ? [url!] : [img])
                }
            }
            .onAppear {
                guard !initialized else { return }
                initialized = true
                if let saved = UserDefaults.standard.string(forKey: styleKey), let st = CardStyle(rawValue: saved) {
                    selectedStyle = st
                }
                if let inkRaw = UserDefaults.standard.string(forKey: inkKey), let ink = StickerInk(rawValue: inkRaw) {
                    stickerInk = ink
                }
            }
        }
    }

    private func secondaryActionButton(title: String, icon: String, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            Label(title, systemImage: icon)
                .font(.system(size: 14.4, weight: .semibold))
                .foregroundStyle(palette.text)
                .frame(maxWidth: .infinity)
                .frame(height: 43.2)
                .hevySolid(palette, in: .capsule, fill: palette.surface2)
        }
        .buttonStyle(.hevyPress)
    }

    private func copyImage(model: CardModel) {
        let img = ShareCardRenderer.render(style: selectedStyle, model: model, theme: cardTheme)
        if let png = img.pngData() {
            UIPasteboard.general.setData(png, forPasteboardType: "public.png")
        } else {
            UIPasteboard.general.image = img
        }
        Haptics.success()
        store.showToast("Copied — paste it into a story or chat")
    }

    private func openShare(model: CardModel) {
        shareImage = ShareCardRenderer.render(style: selectedStyle, model: model, theme: cardTheme)
        showActivity = true
    }

    private func writeTempPNG(_ data: Data) -> URL? {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("hevy-\(selectedStyle.rawValue).png")
        try? data.write(to: url, options: .atomic)
        return url
    }
}

/// Renders each card once per style/theme instead of all six on every body pass.
/// ponytail: keyed by style + theme description; model is fixed for the sheet's lifetime.
@MainActor
final class CardImageCache {
    private var images: [String: UIImage] = [:]

    func image(style: CardStyle, model: CardModel, theme: CardTheme) -> UIImage {
        let key = "\(style)|\(String(describing: theme))"
        if let hit = images[key] { return hit }
        let img = ShareCardRenderer.render(style: style, model: model, theme: theme)
        images[key] = img
        return img
    }
}
