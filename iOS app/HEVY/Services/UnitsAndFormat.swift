import Foundation

public enum UnitFormat {
    public static let lbPerKg: Double = 2.2046226218
    public static let cmPerIn: Double = 2.54

    public static func toShown(_ kg: Double, unit: WeightUnit) -> Double {
        let v = unit == .lb ? kg * lbPerKg : kg
        return (v * 10.0).rounded() / 10.0
    }

    public static func fromShown(_ value: Double, unit: WeightUnit) -> Double {
        unit == .lb ? value / lbPerKg : value
    }

    public static func fmtNum(_ n: Double, maxFractionDigits: Int = 1) -> String {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "en_US")
        f.numberStyle = .decimal
        f.maximumFractionDigits = maxFractionDigits
        f.minimumFractionDigits = 0
        return f.string(from: NSNumber(value: n)) ?? "\(n)"
    }

    public static func fmtWeight(_ kg: Double, unit: WeightUnit) -> String {
        "\(fmtNum(toShown(kg, unit: unit), maxFractionDigits: 1)) \(unit.rawValue)"
    }

    public static func fmtVolume(_ kg: Double, unit: WeightUnit) -> String {
        let v = (unit == .lb ? kg * lbPerKg : kg).rounded()
        return "\(fmtNum(v, maxFractionDigits: 0)) \(unit.rawValue)"
    }

    public static func weightSteps(unit: WeightUnit) -> (small: Double, big: Double) {
        unit == .lb ? (2.5, 5.0) : (1.0, 5.0)
    }

    public static func cmToFtIn(_ cm: Double) -> (ft: Int, inch: Int) {
        let total = Int((cm / cmPerIn).rounded())
        return (total / 12, total % 12)
    }

    public static func ftInToCm(ft: Int, inch: Int) -> Double {
        Double((ft * 12 + inch)) * cmPerIn
    }

    public static func fmtDuration(_ ms: Double) -> String {
        let m = Int((ms / 60_000.0).rounded())
        if m < 60 { return "\(m)m" }
        return "\(m / 60)h \(m % 60)m"
    }

    public static func fmtClock(_ ms: Double) -> String {
        let s = max(0, Int(floor(ms / 1000.0)))
        let h = s / 3600
        let mm = (s % 3600) / 60
        let ss = s % 60
        if h > 0 {
            return String(format: "%d:%02d:%02d", h, mm, ss)
        }
        return String(format: "%02d:%02d", mm, ss)
    }

    public static func fmtRest(_ ms: Double?) -> String {
        guard let ms, ms > 0 else { return "--" }
        let s = Int((ms / 1000.0).rounded())
        if s < 60 { return "\(s)s" }
        return "\(s / 60)m \(s % 60)s"
    }

    public static func fmtDate(_ ms: Double, style: DateStyle = .short) -> String {
        let date = Date(timeIntervalSince1970: ms / 1000.0)
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        switch style {
        case .short:
            f.dateFormat = "EEE, d MMM"
        case .shortWithYear:
            f.dateFormat = "EEE, d MMM yyyy"
        case .dayMonth:
            f.dateFormat = "d MMM"
        case .dayMonthYear:
            f.dateFormat = "d MMM yyyy"
        case .monthYear:
            f.dateFormat = "MMMM yyyy"
        case .fullDayTitle:
            f.dateFormat = "EEEE d MMMM"
        case .slashShort:
            f.dateFormat = "dd/MM/yy"
        case .isoDay:
            f.locale = Locale(identifier: "en_US_POSIX")
            f.dateFormat = "yyyy-MM-dd"
        }
        return f.string(from: date)
    }

    public enum DateStyle: Sendable {
        case short, shortWithYear, dayMonth, dayMonthYear, monthYear, fullDayTitle, slashShort, isoDay
    }

    public static func fmtTime(_ ms: Double) -> String {
        let date = Date(timeIntervalSince1970: ms / 1000.0)
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US")
        f.dateFormat = "h:mm a"
        return f.string(from: date)
    }

    public static func fmtExactTime(_ ms: Double) -> String {
        let date = Date(timeIntervalSince1970: ms / 1000.0)
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US")
        f.dateFormat = "h:mm:ss a"
        return f.string(from: date)
    }

    public static func ago(_ t: Double, now: Double = Date().timeIntervalSince1970 * 1000.0) -> String {
        let h = (now - t) / 3_600_000.0
        if h < 1 { return "just now" }
        if h < 24 { return "\(Int(floor(h)))h ago" }
        let d = Int(floor(h / 24.0))
        if d == 1 { return "yesterday" }
        if d < 30 { return "\(d)d ago" }
        if d < 365 { return "\(d / 30)mo ago" }
        return "\(d / 365)y ago"
    }

    public static func plural(_ n: Int, _ word: String) -> String {
        "\(n) \(word)\(n == 1 ? "" : "s")"
    }

    public static func fmtSet(weight: Double, reps: Int, effort: Int?, unit: WeightUnit) -> String {
        let w = weight > 0 ? fmtWeight(weight, unit: unit) : "BW"
        if reps > 0 {
            if let eff = effort, let meta = EffortCatalog.map[eff] {
                return "\(w) × \(reps) · \(meta.label)"
            }
            return "\(w) × \(reps)"
        }
        if let eff = effort, let meta = EffortCatalog.map[eff] {
            return "\(w) · \(meta.label)"
        }
        return w
    }

    public static func fmtSet(_ set: SetEntry, unit: WeightUnit) -> String {
        fmtSet(weight: set.weight, reps: set.reps, effort: set.effort, unit: unit)
    }

    public static func uid() -> String {
        let chars = Array("0123456789abcdefghijklmnopqrstuvwxyz")
        var part = ""
        for _ in 0..<8 {
            part.append(chars[Int.random(in: 0..<chars.count)])
        }
        let ts = String(Int64(Date().timeIntervalSince1970 * 1000.0), radix: 36)
        return part + ts
    }

    public static func nowMs() -> Double {
        Date().timeIntervalSince1970 * 1000.0
    }
}
