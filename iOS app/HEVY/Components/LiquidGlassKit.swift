import SwiftUI
import UIKit

// MARK: - Ambient Backdrop Background

public struct BackdropBackgroundView: View {
    public let palette: AppPalette

    public init(palette: AppPalette) {
        self.palette = palette
    }

    public var body: some View {
        ZStack {
            palette.bg.ignoresSafeArea()
            if let bd = palette.backdrop {
                let cols = bd.colors
                let glowOpacity: Double = palette.isDark ? 0.6 : 0.5 // web --glow 60% dark, 50% light
                GeometryReader { geo in
                    ZStack {
                        RadialGradient(
                            colors: [cols[0].opacity(glowOpacity), .clear],
                            center: UnitPoint(x: 0.05, y: 0.02),
                            startRadius: 10,
                            endRadius: max(geo.size.width, geo.size.height) * 0.65
                        )
                        RadialGradient(
                            colors: [cols[1].opacity(glowOpacity * 0.8), .clear],
                            center: UnitPoint(x: 0.98, y: 0.35),
                            startRadius: 10,
                            endRadius: max(geo.size.width, geo.size.height) * 0.62
                        )
                        RadialGradient(
                            colors: [cols[2].opacity(glowOpacity), .clear],
                            center: UnitPoint(x: 0.30, y: 0.98),
                            startRadius: 10,
                            endRadius: max(geo.size.width, geo.size.height) * 0.65
                        )
                    }
                    .ignoresSafeArea()
                }
                .allowsHitTesting(false)
            }
        }
    }
}

// MARK: - Card Container Modifier

public struct HevyCardModifier: ViewModifier {
    public let palette: AppPalette
    public var cornerRadius: CGFloat = 22
    public var padding: CGFloat = 16

    public func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(palette.surface)
            )
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(palette.sep, lineWidth: 0.5)
            )
    }
}

public extension View {
    func hevyCard(_ palette: AppPalette, cornerRadius: CGFloat = 22, padding: CGFloat = 16) -> some View {
        modifier(HevyCardModifier(palette: palette, cornerRadius: cornerRadius, padding: padding))
    }

    func hevyGroup(_ palette: AppPalette, cornerRadius: CGFloat = 22) -> some View {
        self
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(palette.surface)
            )
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(palette.sep, lineWidth: 0.5)
            )
            .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
    }
}

// MARK: - Avatar Circle

public struct AvatarCircleView: View {
    public let profile: Profile
    public let palette: AppPalette
    public var size: CGFloat = 44

    private var initial: String {
        let trimmed = profile.name.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.first.map { String($0).uppercased() } ?? "A"
    }

    private var decodedImage: UIImage? {
        guard let dataUrl = profile.avatar,
              let comma = dataUrl.firstIndex(of: ","),
              let data = Data(base64Encoded: String(dataUrl[dataUrl.index(after: comma)...])) else {
            return nil
        }
        return UIImage(data: data)
    }

    public var body: some View {
        Group {
            if let img = decodedImage {
                Image(uiImage: img)
                    .resizable()
                    .scaledToFill()
            } else {
                ZStack {
                    Circle().fill(palette.accentColor)
                    Text(initial)
                        .font(.system(size: size * 0.4, weight: .bold))
                        .foregroundStyle(palette.onAccent)
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
    }
}

// MARK: - Settings Tile Icon

/// Web `.tile`: 30px solid rounded square with an 18px white glyph, at the 90% content zoom.
public struct SettingsTileIcon: View {
    public let systemName: String
    public let color: Color
    public var foreground: Color = .white
    public var size: CGFloat = 27

    public var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.267, style: .continuous)
                .fill(color)
            Image(systemName: systemName)
                .font(.system(size: size * 0.56, weight: .semibold))
                .foregroundStyle(foreground)
        }
        .frame(width: size, height: size)
    }
}

// MARK: - Routine Icon & Tile

public struct RoutineIconView: View {
    public let iconName: String?
    public let color: RoutineColor
    public var size: CGFloat = 22
    public var withTile: Bool = false

    private var resolved: RoutineIconName {
        RoutineIconName.from(raw: iconName)
    }

    public var body: some View {
        if withTile {
            ZStack {
                RoundedRectangle(cornerRadius: 14.4, style: .continuous)
                    .fill(color.color.opacity(0.18))
                Image(systemName: resolved.sfSymbol)
                    .font(.system(size: size, weight: .semibold))
                    .foregroundStyle(color.color)
            }
            .frame(width: size * 2, height: size * 2)
        } else {
            Image(systemName: resolved.sfSymbol)
                .font(.system(size: size, weight: .semibold))
                .foregroundStyle(color.color)
        }
    }
}

/// Web Row `tint={routineColor}`: solid tile in the workout's colour, glyph dark on light colours, white on dark.
public struct RoutineGlyphTile: View {
    public let routine: Routine
    public var size: CGFloat = 27

    public var body: some View {
        let icon = RoutineIconName.from(raw: routine.icon)
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.267, style: .continuous)
                .fill(routine.color.color)
            Image(systemName: icon.sfSymbol)
                .font(.system(size: size * 0.56, weight: .semibold))
                .foregroundStyle(ThemeEngine.inkOn(routine.color.hex))
        }
        .frame(width: size, height: size)
    }
}

// MARK: - Segmented Control (web `.seg` / `.seg-sm`)

/// Track in surface-2 with a sliding thumb drawn under the labels, so the selected label always
/// stays readable (a glass thumb rendered over the text and hid it).
public struct SegmentedGlassPicker<T: Hashable>: View {
    public let options: [(value: T, label: String)]
    @Binding public var selection: T
    public let palette: AppPalette
    public var compact: Bool = false
    @Namespace private var thumbNS

    public init(options: [(T, String)], selection: Binding<T>, palette: AppPalette, compact: Bool = false) {
        self.options = options.map { (value: $0.0, label: $0.1) }
        self._selection = selection
        self.palette = palette
        self.compact = compact
    }

    public var body: some View {
        let height: CGFloat = compact ? 23.4 : 32.4
        let inset: CGFloat = compact ? 1.8 : 2.7
        let thumbRadius: CGFloat = compact ? height / 2 : 8.1
        let trackRadius: CGFloat = compact ? height / 2 + inset : 10.8
        HStack(spacing: 0) {
            ForEach(Array(options.enumerated()), id: \.offset) { _, opt in
                let isSelected = opt.value == selection
                Button {
                    guard selection != opt.value else { return }
                    Haptics.tick()
                    withAnimation(.spring(duration: 0.36, bounce: 0.18)) {
                        selection = opt.value
                    }
                } label: {
                    Text(opt.label)
                        .font(.system(size: compact ? 11.7 : 13.5, weight: compact ? .semibold : .medium))
                        .foregroundStyle(isSelected ? palette.text : palette.text2)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity)
                        .frame(height: height)
                        .background {
                            if isSelected {
                                RoundedRectangle(cornerRadius: thumbRadius, style: .continuous)
                                    .fill(palette.isDark ? Color(hex: "#3a3a3f") : Color.white)
                                    .overlay(
                                        RoundedRectangle(cornerRadius: thumbRadius, style: .continuous)
                                            .strokeBorder(palette.isDark ? Color.white.opacity(0.14) : Color.black.opacity(0.06), lineWidth: 0.5)
                                    )
                                    .shadow(color: .black.opacity(palette.isDark ? 0.28 : 0.12), radius: 4.5, y: 2.7)
                                    .matchedGeometryEffect(id: "seg-thumb", in: thumbNS)
                            }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.hevyPress)
            }
        }
        .padding(inset)
        .background(
            RoundedRectangle(cornerRadius: trackRadius, style: .continuous)
                .fill(palette.surface2)
        )
    }
}

// MARK: - Full-Spectrum Hue Slider

public struct HueSliderView: View {
    public let currentHex: String
    public let palette: AppPalette
    public let onChange: (String) -> Void

    @State private var hue: Double = 68

    public init(currentHex: String, palette: AppPalette, onChange: @escaping (String) -> Void) {
        self.currentHex = currentHex
        self.palette = palette
        self.onChange = onChange
        self._hue = State(initialValue: ThemeEngine.hexToHue(currentHex))
    }

    private static let spectrumColors: [Color] = stride(from: 0.0, through: 360.0, by: 45.0).map {
        Color(hex: ThemeEngine.hueToHex($0))
    }

    public var body: some View {
        VStack(spacing: 9) {
            GeometryReader { geo in
                let trackW = max(1, geo.size.width - 34)
                let thumbX = (hue / 359.0) * trackW
                let activeHex = ThemeEngine.hueToHex(hue)

                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(LinearGradient(colors: Self.spectrumColors, startPoint: .leading, endPoint: .trailing))
                        .frame(height: 27)

                    Circle()
                        .fill(Color(hex: activeHex))
                        .frame(width: 30.6, height: 30.6)
                        .overlay(Circle().strokeBorder(Color.white, lineWidth: 4))
                        .shadow(color: .black.opacity(0.35), radius: 6, y: 2)
                        .offset(x: thumbX)
                }
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onChanged { val in
                            let frac = max(0, min(1, (val.location.x - 17) / trackW))
                            let next = (frac * 359.0).rounded()
                            if abs(next - hue) >= 1 {
                                hue = next
                                onChange(ThemeEngine.hueToHex(next))
                            }
                        }
                        .onEnded { _ in
                            Haptics.tap()
                        }
                )
            }
            .frame(height: 32.4)

            HStack(spacing: 7.2) {
                Circle()
                    .fill(Color(hex: currentHex))
                    .frame(width: 12.6, height: 12.6)
                Text(currentHex.uppercased())
                    .font(.system(size: 11.7, weight: .semibold, design: .monospaced))
                    .foregroundStyle(palette.text2)
                Spacer()
            }
        }
        .onChange(of: currentHex) { _, newVal in
            let nextHue = ThemeEngine.hexToHue(newVal)
            if abs(nextHue - hue) > 2 {
                hue = nextHue
            }
        }
    }
}

// MARK: - Stepper Control

public struct HevyStepper: View {
    @Binding public var value: Int
    public let range: ClosedRange<Int>
    public let palette: AppPalette
    public var suffix: String = ""

    public var body: some View {
        HStack(spacing: 0) {
            Button {
                if value > range.lowerBound {
                    value -= 1
                    Haptics.tick()
                }
            } label: {
                Image(systemName: "minus")
                    .font(.system(size: 12.6, weight: .bold))
                    .frame(width: 34.2, height: 30.6)
                    .foregroundStyle(value > range.lowerBound ? palette.text : palette.text3)
            }
            .buttonStyle(.hevyPress)
            .disabled(value <= range.lowerBound)

            Text(suffix.isEmpty ? "\(value)" : "\(value)\(suffix)")
                .font(.system(size: 14.4, weight: .bold).monospacedDigit())
                .foregroundStyle(palette.text)
                .frame(minWidth: 19.8)

            Button {
                if value < range.upperBound {
                    value += 1
                    Haptics.tick()
                }
            } label: {
                Image(systemName: "plus")
                    .font(.system(size: 12.6, weight: .bold))
                    .frame(width: 34.2, height: 30.6)
                    .foregroundStyle(value < range.upperBound ? palette.text : palette.text3)
            }
            .buttonStyle(.hevyPress)
            .disabled(value >= range.upperBound)
        }
        .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(palette.surface2))
    }
}

// MARK: - Porcelain 3-Bar LogoMark

public struct LogoMarkView: View {
    public var size: CGFloat = 96
    public var isDark: Bool = true
    public var animated: Bool = false

    @State private var appeared = false

    public var body: some View {
        let bgTop = isDark ? Color(hex: "#3a3b42") : Color.white
        let bgBot = isDark ? Color(hex: "#0d0d10") : Color(hex: "#d9dae1")
        let b0Top = isDark ? Color(hex: "#5d5e68") : Color(hex: "#dcdee5")
        let b0Bot = isDark ? Color(hex: "#41424a") : Color(hex: "#bcbec8")
        let b1Top = isDark ? Color(hex: "#9a9ba6") : Color(hex: "#a3a4ae")
        let b1Bot = isDark ? Color(hex: "#6d6e79") : Color(hex: "#7c7d88")
        let orangeTop = Color(hex: "#ff9a4d")
        let orangeBot = Color(hex: "#ff5a0f")

        let u = size / 100.0

        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 22.5 * u, style: .continuous)
                .fill(LinearGradient(colors: [bgTop, bgBot], startPoint: .topLeading, endPoint: .bottomTrailing))
                .shadow(color: .black.opacity(isDark ? 0.45 : 0.16), radius: 14 * u, y: 6 * u)

            // Bar 1
            RoundedRectangle(cornerRadius: 5 * u, style: .continuous)
                .fill(LinearGradient(colors: [b0Top, b0Bot], startPoint: .top, endPoint: .bottom))
                .frame(width: 16 * u, height: 24 * u)
                .scaleEffect(y: (!animated || appeared) ? 1 : 0.05, anchor: .bottom)
                .offset(x: 16 * u, y: 56 * u)
                .animation(.spring(duration: 0.55, bounce: 0.25).delay(0.08), value: appeared)

            // Bar 2
            RoundedRectangle(cornerRadius: 5 * u, style: .continuous)
                .fill(LinearGradient(colors: [b1Top, b1Bot], startPoint: .top, endPoint: .bottom))
                .frame(width: 16 * u, height: 40 * u)
                .scaleEffect(y: (!animated || appeared) ? 1 : 0.05, anchor: .bottom)
                .offset(x: 42 * u, y: 40 * u)
                .animation(.spring(duration: 0.55, bounce: 0.25).delay(0.18), value: appeared)

            // Bar 3 (Orange hero bar with warm glow)
            RoundedRectangle(cornerRadius: 5 * u, style: .continuous)
                .fill(LinearGradient(colors: [orangeTop, orangeBot], startPoint: .top, endPoint: .bottom))
                .frame(width: 16 * u, height: 60 * u)
                .shadow(color: orangeBot.opacity(0.55), radius: 9 * u, y: 3 * u)
                .scaleEffect(y: (!animated || appeared) ? 1 : 0.05, anchor: .bottom)
                .offset(x: 68 * u, y: 20 * u)
                .animation(.spring(duration: 0.6, bounce: 0.28).delay(0.28), value: appeared)
        }
        .frame(width: size, height: size)
        .onAppear {
            if animated { appeared = true }
        }
    }
}

// MARK: - Toast Banner (Liquid Glass Pill)

public struct ToastBannerView: View {
    public let toast: ToastMessage
    public let palette: AppPalette
    public let onAction: () -> Void

    public var body: some View {
        HStack(spacing: 10.8) {
            Text(toast.text)
                .font(.system(size: 12.6, weight: .semibold))
                .foregroundStyle(palette.text)
                .lineLimit(2)
            if let actionLabel = toast.actionLabel {
                Button(actionLabel) {
                    Haptics.tap()
                    onAction()
                }
                .font(.system(size: 12.6, weight: .bold))
                .foregroundStyle(palette.accentText)
            }
        }
        .padding(.horizontal, 16.2)
        .padding(.vertical, 10.8)
        .hevyFloatingGlass(palette, in: .capsule)
        .shadow(color: .black.opacity(palette.isDark ? 0.32 : 0.12), radius: 18, y: 8)
        .transition(.move(edge: .top).combined(with: .opacity))
    }
}

// MARK: - Primary & Secondary Glass Buttons

public struct AccentPillButton: View {
    public let title: String
    public var systemImage: String? = nil
    public let palette: AppPalette
    public var disabled: Bool = false
    public var fullWidth: Bool = true
    public let action: () -> Void

    public var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            HStack(spacing: 7.2) {
                if let systemImage {
                    Image(systemName: systemImage)
                        .font(.system(size: 14.4, weight: .bold))
                }
                Text(title)
                    .font(.system(size: 15.3, weight: .bold))
            }
            .foregroundStyle(palette.onAccent)
            .frame(maxWidth: fullWidth ? .infinity : nil)
            .padding(.horizontal, 19.8)
            .frame(height: 46.8)
            .background(Capsule().fill(palette.accentColor))
            .opacity(disabled ? 0.4 : 1)
        }
        .buttonStyle(.hevyPress)
        .disabled(disabled)
    }
}
