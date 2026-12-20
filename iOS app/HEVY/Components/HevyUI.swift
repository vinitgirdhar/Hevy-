import SwiftUI
import UIKit

/// Sizes of the web app's shared CSS (`.row`, `.section-title`, `.gbtn`, `.group`) at its 90% content zoom.
public enum HevyMetrics {
    public static let rowMinHeight: CGFloat = 50.4      // .row min-height 56
    public static let rowPadding: CGFloat = 16.2        // .row padding 0 18
    public static let rowGap: CGFloat = 12.6            // .row gap 14
    public static let rowFont: CGFloat = 15.3           // .row font 17
    public static let subFont: CGFloat = 11.7           // .row small 13
    public static let iconColumn: CGFloat = 27          // .tile 30
    public static let dividerInset: CGFloat = 52.2      // .row + .row::before left 58
    public static let radius: CGFloat = 19.8            // --radius 22
    public static let headerButton: CGFloat = 43.2      // .gbtn 48
    public static let avatar: CGFloat = 41.4            // topbar avatar 46
}

public enum HevyRowTone {
    case normal, accent, danger
}

/// Web `<Row>`: optional icon (solid tile when `tint` is set), label with optional sub line,
/// optional value text, trailing control and chevron.
public struct HevyRowLabel<Trailing: View>: View {
    public let palette: AppPalette
    public var icon: String? = nil
    public var tint: Color? = nil
    public var title: String
    public var sub: String? = nil
    public var value: String? = nil
    public var tone: HevyRowTone = .normal
    public var chevron: Bool = false
    private let trailing: Trailing

    public init(
        palette: AppPalette,
        icon: String? = nil,
        tint: Color? = nil,
        title: String,
        sub: String? = nil,
        value: String? = nil,
        tone: HevyRowTone = .normal,
        chevron: Bool = false,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.palette = palette
        self.icon = icon
        self.tint = tint
        self.title = title
        self.sub = sub
        self.value = value
        self.tone = tone
        self.chevron = chevron
        self.trailing = trailing()
    }

    private var titleColor: Color {
        switch tone {
        case .normal: palette.text
        case .accent: palette.accentText
        case .danger: palette.bad
        }
    }

    public var body: some View {
        HStack(spacing: HevyMetrics.rowGap) {
            if let icon {
                Group {
                    if let tint {
                        SettingsTileIcon(systemName: icon, color: tint)
                    } else {
                        Image(systemName: icon)
                            .hevyFont(19, weight: .medium)
                            .foregroundStyle(titleColor)
                    }
                }
                .frame(width: HevyMetrics.iconColumn)
            }
            VStack(alignment: .leading, spacing: 1.8) {
                Text(title)
                    .hevyFont(HevyMetrics.rowFont)
                    .foregroundStyle(titleColor)
                    .lineLimit(1)
                if let sub {
                    Text(sub)
                        .hevyFont(HevyMetrics.subFont)
                        .foregroundStyle(palette.text2)
                        .fixedSize(horizontal: false, vertical: true)
                        .multilineTextAlignment(.leading)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let value {
                Text(value)
                    .hevyFont(HevyMetrics.rowFont, mono: true)
                    .foregroundStyle(palette.text2)
                    .lineLimit(1)
            }
            trailing
            if chevron {
                Image(systemName: "chevron.right")
                    .hevyFont(14, weight: .semibold)
                    .foregroundStyle(palette.text3)
            }
        }
        .padding(.horizontal, HevyMetrics.rowPadding)
        .padding(.vertical, sub == nil ? 0 : 9)
        .frame(minHeight: HevyMetrics.rowMinHeight)
        .contentShape(Rectangle())
    }
}

public extension HevyRowLabel where Trailing == EmptyView {
    init(
        palette: AppPalette,
        icon: String? = nil,
        tint: Color? = nil,
        title: String,
        sub: String? = nil,
        value: String? = nil,
        tone: HevyRowTone = .normal,
        chevron: Bool = false
    ) {
        self.init(palette: palette, icon: icon, tint: tint, title: title, sub: sub, value: value, tone: tone, chevron: chevron) {
            EmptyView()
        }
    }
}

/// Hairline between rows, inset past the icon like web `.row + .row::before`.
public struct HevyDivider: View {
    public let palette: AppPalette
    public var inset: CGFloat = HevyMetrics.dividerInset

    public init(palette: AppPalette, inset: CGFloat = HevyMetrics.dividerInset) {
        self.palette = palette
        self.inset = inset
    }

    public var body: some View {
        Rectangle()
            .fill(palette.sep)
            .frame(height: 0.5)
            .padding(.leading, inset)
    }
}

/// Web `.section-title`.
public struct HevySectionTitle: View {
    public let title: String
    public let palette: AppPalette

    public init(_ title: String, palette: AppPalette) {
        self.title = title
        self.palette = palette
    }

    public var body: some View {
        Text(title)
            .hevyFont(13.5, weight: .semibold)
            .foregroundStyle(palette.text2)
            .padding(.horizontal, 18)
            .padding(.top, 19.8)
            .padding(.bottom, 7.2)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Web `.scroll .gbtn.glass`: header buttons in Liquid Glass, like the system tab bar.
public struct HevyHeaderButtonStyle: ButtonStyle {
    public let palette: AppPalette
    public var circle: Bool = false

    public init(palette: AppPalette, circle: Bool = false) {
        self.palette = palette
        self.circle = circle
    }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .hevyFont(15.3, weight: .medium)
            .foregroundStyle(palette.text)
            .padding(.horizontal, circle ? 0 : 12.6)
            .frame(minWidth: HevyMetrics.headerButton, minHeight: HevyMetrics.headerButton)
            .frame(width: circle ? HevyMetrics.headerButton : nil)
            .hevyGlass(palette, in: .capsule)
            .scaleEffect(configuration.isPressed ? 0.94 : 1)
            .animation(.spring(duration: 0.3), value: configuration.isPressed)
    }
}

public extension AppPalette {
    var headerButtonFill: Color { isDark ? Color(hex: "#1c1c1f") : surface2 }
    var headerButtonEdge: Color { isDark ? Color.white.opacity(0.08) : sep }
    /// Floating layers (mini bar, rest pill, toast): web `--glass` tint over the system glass.
    var glassTint: Color { isDark ? Color(red: 28 / 255, green: 28 / 255, blue: 31 / 255).opacity(0.55) : Color.white.opacity(0.6) }
}

/// Web `.group` drawn row by row inside a plain `List`, so rows keep native swipe actions and
/// reordering while the group looks like the web card (rounded ends, inset hairlines).
public struct HevyListRowModifier: ViewModifier {
    public let palette: AppPalette
    public let isFirst: Bool
    public let isLast: Bool
    public var dividerInset: CGFloat = HevyMetrics.dividerInset

    public func body(content: Content) -> some View {
        let r = HevyMetrics.radius
        content
            .background(palette.surface)
            .overlay(alignment: .top) {
                if !isFirst {
                    HevyDivider(palette: palette, inset: dividerInset)
                }
            }
            .clipShape(
                UnevenRoundedRectangle(
                    topLeadingRadius: isFirst ? r : 0,
                    bottomLeadingRadius: isLast ? r : 0,
                    bottomTrailingRadius: isLast ? r : 0,
                    topTrailingRadius: isFirst ? r : 0,
                    style: .continuous
                )
            )
            .listRowInsets(EdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 16))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}

public extension View {
    func hevyListRow(_ palette: AppPalette, isFirst: Bool, isLast: Bool, dividerInset: CGFloat = HevyMetrics.dividerInset) -> some View {
        modifier(HevyListRowModifier(palette: palette, isFirst: isFirst, isLast: isLast, dividerInset: dividerInset))
    }

    /// A row that is page chrome inside a List (top bar, section title): no background, no separator.
    func hevyListChrome(top: CGFloat = 0, bottom: CGFloat = 0) -> some View {
        self
            .listRowInsets(EdgeInsets(top: top, leading: 16, bottom: bottom, trailing: 16))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}

public extension View {
    /// Solid chip on a card surface (used where a glass chip would sit on another fill).
    func hevySolid<S: Shape>(_ palette: AppPalette, in shape: S, fill: Color? = nil) -> some View {
        self
            .background(shape.fill(fill ?? palette.headerButtonFill))
            .overlay(shape.stroke(palette.headerButtonEdge, lineWidth: 0.5))
    }

    /// Round/capsule page buttons (header actions, date bar, steppers): system Liquid Glass like the
    /// tab bar, forced to the app's theme so it stays dark glass on the black page.
    func hevyGlass<S: Shape>(_ palette: AppPalette, in shape: S) -> some View {
        // Tinted like the floating glass so it doesn't read as a whitish haze on the black page.
        glassEffect(.regular.tint(palette.glassTint).interactive(), in: shape)
            .environment(\.colorScheme, palette.isDark ? .dark : .light)
    }

    /// Floating layers (mini bar, rest pill, toast, docks): glass tinted like web `--glass`.
    func hevyFloatingGlass<S: Shape>(_ palette: AppPalette, in shape: S) -> some View {
        glassEffect(.regular.tint(palette.glassTint).interactive(), in: shape)
    }
}

/// Native-feel press feedback: slight shrink + dim with a quick spring. Replaces `.plain`.
public struct HevyPressStyle: ButtonStyle {
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.82 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.8), value: configuration.isPressed)
    }
}

public extension ButtonStyle where Self == HevyPressStyle {
    static var hevyPress: HevyPressStyle { HevyPressStyle() }
}

/// Pinned tab header: stays on top while content scrolls under a blurred band.
public struct HevyHeaderBarModifier: ViewModifier {
    let palette: AppPalette
    public func body(content: Content) -> some View {
        content
            .padding(.horizontal, 16)
            .padding(.top, 4)
            .padding(.bottom, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                Rectangle()
                    .fill(.ultraThinMaterial)
                    .overlay(alignment: .bottom) {
                        Rectangle().fill(palette.sep).frame(height: 0.5)
                    }
                    .ignoresSafeArea(edges: .top)
            }
            .environment(\.colorScheme, palette.isDark ? .dark : .light)
    }
}

public extension View {
    func hevyHeaderBar(_ palette: AppPalette) -> some View {
        modifier(HevyHeaderBarModifier(palette: palette))
    }
}

/// One "Done" bar above every keyboard in this presentation (number pads have no return key).
/// Apply once per presentation root, not per field, or the bar repeats.
public struct HevyKeyboardDoneModifier: ViewModifier {
    public func body(content: Content) -> some View {
        content.toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") {
                    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                }
                .fontWeight(.semibold)
            }
        }
    }
}

public extension View {
    func hevyKeyboardDone() -> some View { modifier(HevyKeyboardDoneModifier()) }
}

/// Toast + confirm dialog for one presentation level. SwiftUI can't show a root overlay or dialog
/// above a sheet/cover, so every level hosts its own; only the topmost (`isTop`) is live.
@MainActor
public struct HevyOverlayHostModifier: ViewModifier {
    @Environment(AppStore.self) private var store
    let palette: AppPalette
    let isTop: Bool

    public func body(content: Content) -> some View {
        content
            .overlay(alignment: .top) {
                if isTop, let toast = store.toast {
                    ToastBannerView(toast: toast, palette: palette) {
                        store.triggerToastAction()
                    }
                    .padding(.top, 10.8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                }
            }
            .confirmationDialog(
                store.confirmRequest?.message ?? "",
                isPresented: Binding(
                    get: { isTop && store.confirmRequest != nil },
                    set: { if !$0 { store.confirmRequest = nil } }
                ),
                titleVisibility: .visible
            ) {
                if let req = store.confirmRequest {
                    Button(req.okTitle, role: req.destructive ? .destructive : nil) {
                        let action = req.onConfirm
                        store.confirmRequest = nil
                        action()
                    }
                    Button("Cancel", role: .cancel) {
                        store.confirmRequest = nil
                    }
                }
            }
    }
}

public extension View {
    func hevyOverlayHost(_ palette: AppPalette, isTop: Bool) -> some View {
        modifier(HevyOverlayHostModifier(palette: palette, isTop: isTop))
    }
}

/// Decimal text field that keeps the user's draft ("7.", "62.") while editing and only
/// reformats from the model when not focused. A formatted binding would eat the decimal point.
public struct HevyDecimalField: View {
    let value: Double
    let onChange: (Double) -> Void
    @State private var draft: String = ""
    @FocusState private var focused: Bool

    public init(value: Double, onChange: @escaping (Double) -> Void) {
        self.value = value
        self.onChange = onChange
    }

    static func format(_ v: Double) -> String {
        if v == 0 { return "" }
        return v == v.rounded() ? "\(Int(v))" : "\(v)"
    }

    public var body: some View {
        TextField("0", text: $draft)
            .keyboardType(.decimalPad)
            .focused($focused)
            .onAppear { draft = Self.format(value) }
            .onChange(of: value) { _, v in
                if !focused { draft = Self.format(v) }
            }
            .onChange(of: focused) { _, f in
                if !f { draft = Self.format(value) }
            }
            .onChange(of: draft) { _, raw in
                let clean = raw.replacingOccurrences(of: ",", with: ".")
                let parsed = clean.isEmpty ? 0 : Double(clean)
                guard let parsed, parsed >= 0, parsed != value else { return }
                onChange(parsed)
            }
    }
}

/// Fixed design size that follows the user's text size setting (Dynamic Type).
/// Scaling is capped app-wide with `.dynamicTypeSize(...)` at the root so layouts hold.
public struct HevyScaledFont: ViewModifier {
    @ScaledMetric private var size: CGFloat
    let weight: Font.Weight
    let design: Font.Design
    let mono: Bool

    public init(size: CGFloat, weight: Font.Weight, design: Font.Design, mono: Bool) {
        _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
        self.weight = weight
        self.design = design
        self.mono = mono
    }

    public func body(content: Content) -> some View {
        let f = Font.system(size: size, weight: weight, design: design)
        content.font(mono ? f.monospacedDigit() : f)
    }
}

public extension View {
    func hevyFont(_ size: CGFloat, weight: Font.Weight = .regular, design: Font.Design = .default, mono: Bool = false) -> some View {
        modifier(HevyScaledFont(size: size, weight: weight, design: design, mono: mono))
    }
}
