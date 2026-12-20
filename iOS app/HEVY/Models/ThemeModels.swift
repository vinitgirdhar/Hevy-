import SwiftUI
import UIKit

// MARK: - Theme Enums

public enum ThemeMode: String, Codable, CaseIterable, Hashable, Sendable {
    case dark
    case light
    case system

    public var label: String {
        switch self {
        case .dark: "Dark"
        case .light: "Light"
        case .system: "System"
        }
    }

    public var colorScheme: ColorScheme? {
        switch self {
        case .dark: .dark
        case .light: .light
        case .system: nil
        }
    }
}

public enum AccentPreset: String, Codable, CaseIterable, Hashable, Sendable {
    case yellow
    case red
    case orange
    case pink
    case violet
    case blue
    case cyan

    public var label: String {
        switch self {
        case .yellow: "Neon Yellow"
        case .red: "Racing Red"
        case .orange: "Blaze Orange"
        case .pink: "Hot Pink"
        case .violet: "Ultra Violet"
        case .blue: "Electric Blue"
        case .cyan: "Ice Cyan"
        }
    }

    public var def: ResolvedAccent {
        switch self {
        case .yellow: ResolvedAccent(hex: "#E4FF3A", onHex: "#0b0b0b", lightTextHex: "#6d7a00")
        case .red: ResolvedAccent(hex: "#FF3B47", onHex: "#ffffff", lightTextHex: "#d61f2c")
        case .orange: ResolvedAccent(hex: "#FF7A1A", onHex: "#0b0b0b", lightTextHex: "#c95500")
        case .pink: ResolvedAccent(hex: "#FF3D9A", onHex: "#ffffff", lightTextHex: "#d4157a")
        case .violet: ResolvedAccent(hex: "#9B7BFF", onHex: "#ffffff", lightTextHex: "#6a45f5")
        case .blue: ResolvedAccent(hex: "#3D8BFF", onHex: "#ffffff", lightTextHex: "#1a6dff")
        case .cyan: ResolvedAccent(hex: "#22D3EE", onHex: "#0b0b0b", lightTextHex: "#0a8aa3")
        }
    }
}

public enum FinishMode: String, Codable, CaseIterable, Hashable, Sendable {
    case vivid
    case matte

    public var label: String {
        switch self {
        case .vivid: "Vivid"
        case .matte: "Matte"
        }
    }
}

public enum RoutineColor: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case yellow, green, red, blue, purple, orange, pink, teal, indigo, lime

    public var id: String { rawValue }

    public var hex: String {
        switch self {
        case .yellow: "#ffd60a"
        case .green: "#30d158"
        case .red: "#ff453a"
        case .blue: "#3d8bff"
        case .purple: "#bf5af2"
        case .orange: "#ff9f0a"
        case .pink: "#ff375f"
        case .teal: "#40c8e0"
        case .indigo: "#5e5ce6"
        case .lime: "#a3e635"
        }
    }

    public var color: Color { Color(hex: hex) }
}

public enum RoutineIconName: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case dumbbell
    case barbell
    case kettlebell
    case plate
    case biceps
    case fist
    case flame
    case zap
    case skull
    case trending
    case trophy
    case timer
    case heart
    case footprints
    case bike
    case beef

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .dumbbell: "Dumbbell"
        case .barbell: "Barbell"
        case .kettlebell: "Kettlebell"
        case .plate: "Plate"
        case .biceps: "Arms"
        case .fist: "Strength"
        case .flame: "Intensity"
        case .zap: "Power"
        case .skull: "Beast"
        case .trending: "Progress"
        case .trophy: "PR"
        case .timer: "Timed"
        case .heart: "Cardio"
        case .footprints: "Legs"
        case .bike: "Bike"
        case .beef: "Bulk"
        }
    }

    public var sfSymbol: String {
        switch self {
        case .dumbbell: "dumbbell.fill"
        case .barbell: "figure.strengthtraining.traditional"
        case .kettlebell: "figure.strengthtraining.functional"
        case .plate: "circle.circle.fill"
        case .biceps: "figure.boxing"
        case .fist: "hand.raised.fingers.spread.fill"
        case .flame: "flame.fill"
        case .zap: "bolt.fill"
        case .skull: "bolt.shield.fill"
        case .trending: "chart.line.uptrend.xyaxis"
        case .trophy: "trophy.fill"
        case .timer: "timer"
        case .heart: "heart.fill"
        case .footprints: "figure.walk"
        case .bike: "bicycle"
        case .beef: "fork.knife"
        }
    }

    public static func from(raw: String?) -> RoutineIconName {
        guard let raw else { return .dumbbell }
        if let exact = RoutineIconName(rawValue: raw) { return exact }
        switch raw {
        case "book": return .dumbbell
        case "mountain": return .trending
        case "target": return .plate
        case "rocket": return .zap
        case "activity": return .heart
        case "star": return .trophy
        case "crown": return .trophy
        case "swords": return .fist
        case "shield": return .skull
        case "sun": return .flame
        case "moon": return .timer
        case "leaf": return .footprints
        default: return .dumbbell
        }
    }
}

// MARK: - Tile Colors (iOS Settings style)

public enum TileColor {
    public static let red = Color(hex: "#FF3B47")
    public static let orange = Color(hex: "#FF7A1A")
    public static let yellow = Color(hex: "#FFC400")
    public static let green = Color(hex: "#30D158")
    public static let mint = Color(hex: "#00C7BE")
    public static let cyan = Color(hex: "#22B8EE")
    public static let blue = Color(hex: "#3D8BFF")
    public static let indigo = Color(hex: "#5E5CE6")
    public static let violet = Color(hex: "#9B7BFF")
    public static let pink = Color(hex: "#FF3D9A")
    public static let gray = Color(hex: "#8E8E93")
}

// MARK: - Backdrops (10 Gradient Wallpapers)

public struct BackdropPreset: Identifiable, Hashable, Sendable {
    public let id: String
    public let label: String
    public let mood: String
    public let accentHex: String
    public let colorsHex: [String] // always 3

    public var colors: [Color] { colorsHex.map { Color(hex: $0) } }
}

public enum Backdrops {
    public static let all: [BackdropPreset] = [
        BackdropPreset(id: "sunset", label: "Sunset", mood: "Warm and golden", accentHex: "#ff7a1a", colorsHex: ["#ff7a1a", "#ff3d9a", "#7c3aed"]),
        BackdropPreset(id: "aurora", label: "Aurora", mood: "Northern lights", accentHex: "#30d158", colorsHex: ["#22d3ee", "#30d158", "#3d8bff"]),
        BackdropPreset(id: "ocean", label: "Ocean", mood: "Deep and calm", accentHex: "#22b8ee", colorsHex: ["#0ea5e9", "#3d5afe", "#06b6d4"]),
        BackdropPreset(id: "ember", label: "Ember", mood: "Fire in the belly", accentHex: "#ff9500", colorsHex: ["#ff3b30", "#ff9500", "#b91c1c"]),
        BackdropPreset(id: "lavender", label: "Lavender", mood: "Soft and dreamy", accentHex: "#b49bff", colorsHex: ["#a78bfa", "#f0abfc", "#6366f1"]),
        BackdropPreset(id: "peach", label: "Peach", mood: "Bright and sweet", accentHex: "#fdba74", colorsHex: ["#fdba74", "#fb7185", "#fcd34d"]),
        BackdropPreset(id: "midnight", label: "Midnight", mood: "Late-night grind", accentHex: "#6b8cff", colorsHex: ["#2563eb", "#7c3aed", "#1e1b4b"]),
        BackdropPreset(id: "lime", label: "Lime", mood: "Pure electric", accentHex: "#e4ff3a", colorsHex: ["#e4ff3a", "#22c55e", "#0ea5e9"]),
        BackdropPreset(id: "rose", label: "Rose", mood: "Bold and loud", accentHex: "#ff4d8d", colorsHex: ["#f43f5e", "#ec4899", "#a855f7"]),
        BackdropPreset(id: "mint", label: "Mint", mood: "Fresh and cool", accentHex: "#5eead4", colorsHex: ["#5eead4", "#a7f3d0", "#38bdf8"]),
    ]

    public static func find(_ id: String?) -> BackdropPreset? {
        guard let id else { return nil }
        return all.first(where: { $0.id == id })
    }
}

// MARK: - Resolved Accent & Color Math

public struct ResolvedAccent: Hashable, Sendable {
    public let hex: String
    public let onHex: String
    public let lightTextHex: String

    public var color: Color { Color(hex: hex) }
    public var onColor: Color { Color(hex: onHex) }
    public var lightTextColor: Color { Color(hex: lightTextHex) }
}

public enum ThemeEngine {
    public static func rgbTuple(_ hex: String) -> (Int, Int, Int) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        guard cleaned.count == 6, let n = Int(cleaned, radix: 16) else { return (228, 255, 58) }
        return ((n >> 16) & 255, (n >> 8) & 255, n & 255)
    }

    public static func toHex(_ r: Int, _ g: Int, _ b: Int) -> String {
        String(format: "#%02x%02x%02x", max(0, min(255, r)), max(0, min(255, g)), max(0, min(255, b)))
    }

    public static func resolveAccent(accent: AccentPreset, accentHex: String?) -> ResolvedAccent {
        if let hex = accentHex, isValidHex(hex) {
            let (r, g, b) = rgbTuple(hex)
            let lum = (0.299 * Double(r) + 0.587 * Double(g) + 0.114 * Double(b)) / 255.0
            let on = lum > 0.6 ? "#0b0b0b" : "#ffffff"
            let light = toHex(Int((Double(r) * 0.62).rounded()), Int((Double(g) * 0.62).rounded()), Int((Double(b) * 0.62).rounded()))
            return ResolvedAccent(hex: hex, onHex: on, lightTextHex: light)
        }
        return accent.def
    }

    public static func isValidHex(_ hex: String) -> Bool {
        let pattern = "^#[0-9a-fA-F]{6}$"
        return hex.range(of: pattern, options: .regularExpression) != nil
    }

    public static func hueToHex(_ hue: Double) -> String {
        let h = ((hue.truncatingRemainder(dividingBy: 360)) + 360).truncatingRemainder(dividingBy: 360)
        let s = 1.0
        let l = 0.58
        let a = s * min(l, 1 - l)
        func f(_ n: Double) -> Double {
            let k = (n + h / 30.0).truncatingRemainder(dividingBy: 12.0)
            return l - a * max(-1, min(k - 3, min(9 - k, 1)))
        }
        return toHex(Int((f(0) * 255).rounded()), Int((f(8) * 255).rounded()), Int((f(4) * 255).rounded()))
    }

    public static func hexToHue(_ hex: String) -> Double {
        let (ri, gi, bi) = rgbTuple(hex)
        let r = Double(ri) / 255.0
        let g = Double(gi) / 255.0
        let b = Double(bi) / 255.0
        let mx = max(r, g, b)
        let mn = min(r, g, b)
        let d = mx - mn
        guard d > 0 else { return 0 }
        let h: Double
        if mx == r {
            h = ((g - b) / d).truncatingRemainder(dividingBy: 6)
        } else if mx == g {
            h = (b - r) / d + 2
        } else {
            h = (r - g) / d + 4
        }
        return (h * 60 + 360).truncatingRemainder(dividingBy: 360)
    }

    public static func matteAccent(_ hex: String) -> ResolvedAccent {
        let (ri, gi, bi) = rgbTuple(hex)
        let r = Double(ri) / 255.0
        let g = Double(gi) / 255.0
        let b = Double(bi) / 255.0
        let mx = max(r, g, b)
        let mn = min(r, g, b)
        let d = mx - mn
        var h = 0.0
        if d > 0 {
            if mx == r {
                h = ((g - b) / d).truncatingRemainder(dividingBy: 6)
            } else if mx == g {
                h = (b - r) / d + 2
            } else {
                h = (r - g) / d + 4
            }
            h = (h * 60 + 360).truncatingRemainder(dividingBy: 360)
        }
        let l0 = (mx + mn) / 2
        let s0 = d > 0 ? d / (1 - abs(2 * l0 - 1)) : 0
        let s = s0 * 0.72
        let l = 0.78
        let c = (1 - abs(2 * l - 1)) * s
        let x = c * (1 - abs((h / 60.0).truncatingRemainder(dividingBy: 2) - 1))
        let (r1, g1, b1): (Double, Double, Double) = {
            if h < 60 { return (c, x, 0) }
            if h < 120 { return (x, c, 0) }
            if h < 180 { return (0, c, x) }
            if h < 240 { return (0, x, c) }
            if h < 300 { return (x, 0, c) }
            return (c, 0, x)
        }()
        let m = l - c / 2
        let outR = Int(((r1 + m) * 255).rounded())
        let outG = Int(((g1 + m) * 255).rounded())
        let outB = Int(((b1 + m) * 255).rounded())
        let lum = (0.299 * Double(outR) + 0.587 * Double(outG) + 0.114 * Double(outB)) / 255.0
        let outHex = toHex(outR, outG, outB)
        let lightHex = toHex(Int((Double(outR) * 0.6).rounded()), Int((Double(outG) * 0.6).rounded()), Int((Double(outB) * 0.6).rounded()))
        return ResolvedAccent(hex: outHex, onHex: lum > 0.55 ? "#0b0b0b" : "#ffffff", lightTextHex: lightHex)
    }

    public static func activeAccent(for profile: Profile) -> ResolvedAccent {
        let bd = Backdrops.find(profile.backdrop)
        let vivid = resolveAccent(accent: profile.accent, accentHex: bd?.accentHex ?? profile.accentHex)
        return profile.resolvedFinish == .matte ? matteAccent(vivid.hex) : vivid
    }

    public static func inkOn(_ hex: String) -> Color {
        let (r, g, b) = rgbTuple(hex)
        let lum = (0.299 * Double(r) + 0.587 * Double(g) + 0.114 * Double(b)) / 255.0
        return lum > 0.6 ? Color(hex: "#0b0b0b") : .white
    }

    /// WCAG sRGB relative luminance (> 0.36 -> dark ink, else white) used by share cards.
    public static func wcagInkOn(_ hex: String) -> String {
        let (ri, gi, bi) = rgbTuple(hex)
        func chan(_ v: Int) -> Double {
            let s = Double(v) / 255.0
            return s <= 0.03928 ? s / 12.92 : pow((s + 0.055) / 1.055, 2.4)
        }
        let lum = 0.2126 * chan(ri) + 0.7152 * chan(gi) + 0.0722 * chan(bi)
        return lum > 0.36 ? "#0b0b0c" : "#ffffff"
    }
}

// MARK: - Resolved App Theme Tokens

public struct AppPalette: Sendable {
    public let isDark: Bool
    public let hasBackdrop: Bool
    public let finish: FinishMode
    public let accent: ResolvedAccent
    public let backdrop: BackdropPreset?

    public var bg: Color { isDark ? .black : Color(hex: "#f2f2f7") }
    public var surface: Color {
        if hasBackdrop {
            return isDark ? Color(red: 22/255, green: 22/255, blue: 25/255, opacity: 0.78) : Color.white.opacity(0.74)
        }
        return isDark ? Color(hex: "#141416") : .white
    }
    public var surfaceSolid: Color { isDark ? Color(hex: "#141416") : .white }
    public var surface2: Color { isDark ? Color(hex: "#232327") : Color(hex: "#ececf1") }
    public var surface3: Color { isDark ? Color(hex: "#2e2e33") : Color(hex: "#e0e0e6") }
    public var sheetBg: Color { isDark ? Color(hex: "#0d0d0f") : Color(hex: "#f2f2f7") }
    public var halfSheetBg: Color { isDark ? Color(hex: "#1c1c1f") : .white }
    public var sep: Color { isDark ? Color.white.opacity(0.09) : Color(red: 60/255, green: 60/255, blue: 67/255, opacity: 0.14) }
    public var text: Color { isDark ? .white : .black }
    public var text2: Color { isDark ? Color(red: 235/255, green: 235/255, blue: 245/255, opacity: 0.62) : Color(red: 60/255, green: 60/255, blue: 67/255, opacity: 0.65) }
    public var text3: Color { isDark ? Color(red: 235/255, green: 235/255, blue: 245/255, opacity: 0.32) : Color(red: 60/255, green: 60/255, blue: 67/255, opacity: 0.32) }
    public var accentColor: Color { accent.color }
    public var onAccent: Color { accent.onColor }
    public var accentText: Color { isDark ? accent.color : accent.lightTextColor }
    public var accentSoft: Color { accent.color.opacity(isDark ? 0.15 : 0.16) }
    public var good: Color { Color(hex: "#30d158") }
    public var warn: Color { Color(hex: "#ff9f0a") }
    public var bad: Color { Color(hex: "#ff453a") }
    public var gold: Color { Color(hex: "#ffcc00") }
    public var dropTag: Color { Color(hex: "#a78bfa") }
    public var bodyFill: Color { isDark ? Color(hex: "#3a3d46") : Color(hex: "#c9cbd2") }
    public var bodyJoint: Color { isDark ? Color(hex: "#2a2c33") : Color(hex: "#dadbe0") }
    public var bodyLine: Color { isDark ? Color(hex: "#141519") : Color(hex: "#f4f4f7") }

    public static func make(profile: Profile, systemScheme: ColorScheme) -> AppPalette {
        let isDark: Bool = switch profile.theme {
        case .dark: true
        case .light: false
        case .system: systemScheme == .dark
        }
        let bd = Backdrops.find(profile.backdrop)
        let accent = ThemeEngine.activeAccent(for: profile)
        return AppPalette(isDark: isDark, hasBackdrop: bd != nil, finish: profile.resolvedFinish, accent: accent, backdrop: bd)
    }
}

// MARK: - Color Hex Extension

public extension Color {
    init(hex: String) {
        let (r, g, b) = ThemeEngine.rgbTuple(hex)
        self.init(red: Double(r) / 255.0, green: Double(g) / 255.0, blue: Double(b) / 255.0)
    }
}

public extension UIColor {
    convenience init(hex: String, alpha: CGFloat = 1.0) {
        let (r, g, b) = ThemeEngine.rgbTuple(hex)
        self.init(red: CGFloat(r) / 255.0, green: CGFloat(g) / 255.0, blue: CGFloat(b) / 255.0, alpha: alpha)
    }
}
