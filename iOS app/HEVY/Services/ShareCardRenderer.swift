import CoreGraphics
import Foundation
import UIKit

public enum SplitGroup: String, CaseIterable, Hashable, Sendable {
    case back = "Back"
    case legs = "Legs"
    case chest = "Chest"
    case arms = "Arms"
    case core = "Core"
    case shoulders = "Shoulders"

    public static func of(_ muscle: MuscleId) -> SplitGroup {
        switch muscle {
        case .chest: .chest
        case .upperBack, .trapezius, .lowerBack: .back
        case .deltoids: .shoulders
        case .biceps, .triceps, .forearm: .arms
        case .quadriceps, .hamstring, .gluteal, .adductors, .calves: .legs
        case .abs, .obliques: .core
        }
    }
}

public enum StickerInk: String, CaseIterable, Hashable, Sendable {
    case light
    case dark

    public var label: String {
        self == .light ? "White ink" : "Black ink"
    }
}

public enum CardStyle: String, CaseIterable, Hashable, Sendable, Identifiable {
    case aura, noir, receipt, poster, radar, pill

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .aura: "Aura"
        case .noir: "Noir"
        case .receipt: "Receipt"
        case .poster: "Poster"
        case .radar: "Radar sticker"
        case .pill: "Pill sticker"
        }
    }

    public var isSticker: Bool {
        self == .radar || self == .pill
    }
}

public struct CardModel: Sendable {
    public let kicker: String
    public let title: String
    public let date: String
    public let heroValue: String
    public let heroLabel: String
    public let stats: [(String, String)]
    public let items: [(String, String)]
    public let split: [SplitGroup: Double]
    public let records: Int
    public let streak: Int
    public let name: String
    public let seed: String
}

public struct CardTheme: Sendable {
    public let accentHex: String
    public let colorsHex: [String]
    public let ink: StickerInk
}

public enum ShareCardRenderer {
    public static func muscleSplit(session: Session, exercises: [String: Exercise]) -> [SplitGroup: Double] {
        var out: [SplitGroup: Double] = Dictionary(uniqueKeysWithValues: SplitGroup.allCases.map { ($0, 0.0) })
        for e in session.exercises {
            guard let ex = exercises[e.exerciseId] else { continue }
            let sets = Double(e.sets.filter { $0.done && !$0.isWarmup }.count)
            guard sets > 0 else { continue }
            for m in ex.primary { out[SplitGroup.of(m), default: 0] += sets }
            for m in ex.secondary { out[SplitGroup.of(m), default: 0] += sets * 0.5 }
        }
        return out
    }

    public static func muscleSplit(routine: Routine, exercises: [String: Exercise]) -> [SplitGroup: Double] {
        var out: [SplitGroup: Double] = Dictionary(uniqueKeysWithValues: SplitGroup.allCases.map { ($0, 0.0) })
        for re in routine.exercises {
            guard let ex = exercises[re.exerciseId] else { continue }
            for m in ex.primary { out[SplitGroup.of(m), default: 0] += Double(re.sets) }
            for m in ex.secondary { out[SplitGroup.of(m), default: 0] += Double(re.sets) * 0.5 }
        }
        return out
    }

    private static func firstName(_ name: String) -> String {
        name.trimmingCharacters(in: .whitespacesAndNewlines).split(whereSeparator: \.isWhitespace).first.map(String.init) ?? ""
    }

    private static func bestSetLabel(_ e: SessionExercise, unit: WeightUnit) -> String {
        let done = e.sets.filter { $0.done && !$0.isWarmup }
        guard !done.isEmpty else { return "\(e.sets.count) sets" }
        let top = done.max { a, b in
            if a.weight != b.weight { return a.weight < b.weight }
            return a.reps < b.reps
        }!
        if top.weight <= 0 {
            return top.reps > 0 ? "\(done.count) × \(top.reps)" : "\(done.count) sets"
        }
        return "\(UnitFormat.fmtWeight(top.weight, unit: unit)) × \(top.reps)"
    }

    private static func volumeHero(volume: Int, sets: Int, unit: WeightUnit) -> (String, String) {
        volume > 0 ? (UnitFormat.fmtVolume(Double(volume), unit: unit), "Volume lifted") : ("\(sets)", "Sets done")
    }

    public static func sessionModel(
        session s: Session,
        allSessions: [Session],
        exercises: [String: Exercise],
        profile: Profile
    ) -> CardModel {
        let unit = profile.resolvedWeightUnit
        let sum = StatsEngine.summarize([s])
        let prs = StatsEngine.sessionPRs(s, all: allSessions).count
        let streak = StatsEngine.weeklyStreak(allSessions, goal: profile.weeklyGoal, now: UnitFormat.nowMs()).current
        let hero = volumeHero(volume: sum.volume, sets: sum.sets, unit: unit)
        let dur = sum.durationMs > 0 ? UnitFormat.fmtDuration(sum.durationMs) : "—"
        let items = s.exercises.filter { $0.sets.contains(where: \.done) }.map { e in
            (exercises[e.exerciseId]?.name ?? "Exercise", bestSetLabel(e, unit: unit))
        }
        return CardModel(
            kicker: "Workout",
            title: s.name,
            date: UnitFormat.fmtDate(s.startedAt, style: .short),
            heroValue: hero.0,
            heroLabel: hero.1,
            stats: [("Time", dur), ("Sets", "\(sum.sets)"), ("Records", "\(prs)")],
            items: items,
            split: muscleSplit(session: s, exercises: exercises),
            records: prs,
            streak: streak,
            name: firstName(profile.name),
            seed: s.id
        )
    }

    public static func routineModel(
        routine r: Routine,
        allSessions: [Session],
        exercises: [String: Exercise],
        profile: Profile
    ) -> CardModel {
        let totalSets = r.exercises.reduce(0) { $0 + $1.sets }
        let estMin = max(10, Int((Double(totalSets) * 2.5).rounded()))
        let streak = StatsEngine.weeklyStreak(allSessions, goal: profile.weeklyGoal, now: UnitFormat.nowMs()).current
        return CardModel(
            kicker: "Workout plan",
            title: r.name,
            date: UnitFormat.plural(r.exercises.count, "exercise"),
            heroValue: "\(totalSets)",
            heroLabel: "Sets planned",
            stats: [("Exercises", "\(r.exercises.count)"), ("Sets", "\(totalSets)"), ("Time", "~\(estMin)m")],
            items: r.exercises.map { (exercises[$0.exerciseId]?.name ?? "Exercise", "\($0.sets) × \($0.reps)") },
            split: muscleSplit(routine: r, exercises: exercises),
            records: 0,
            streak: streak,
            name: firstName(profile.name),
            seed: r.id
        )
    }

    public static func dayModel(
        day: Double,
        title: String,
        allSessions: [Session],
        exercises: [String: Exercise],
        profile: Profile
    ) -> CardModel {
        let unit = profile.resolvedWeightUnit
        let daySessions = StatsEngine.sessionsOnDay(allSessions, day: day)
        let sum = StatsEngine.summarize(daySessions)
        let streak = StatsEngine.weeklyStreak(allSessions, goal: profile.weeklyGoal, now: UnitFormat.nowMs()).current
        let hasSessions = !daySessions.isEmpty
        let hero = hasSessions ? volumeHero(volume: sum.volume, sets: sum.sets, unit: unit) : ("Rest", "Recovery day")
        let dur = sum.durationMs > 0 ? UnitFormat.fmtDuration(sum.durationMs) : "—"
        var combinedSplit: [SplitGroup: Double] = Dictionary(uniqueKeysWithValues: SplitGroup.allCases.map { ($0, 0.0) })
        for s in daySessions {
            for (g, v) in muscleSplit(session: s, exercises: exercises) {
                combinedSplit[g, default: 0] += v
            }
        }
        let items = daySessions.map { s -> (String, String) in
            let ss = StatsEngine.summarize([s])
            return (s.name, ss.durationMs > 0 ? UnitFormat.fmtDuration(ss.durationMs) : "\(ss.sets) sets")
        }
        return CardModel(
            kicker: hasSessions ? "Training day" : "Rest day",
            title: title,
            date: UnitFormat.fmtDate(day, style: .dayMonthYear),
            heroValue: hero.0,
            heroLabel: hero.1,
            stats: [("Time", dur), ("Sets", "\(sum.sets)"), ("Reps", "\(sum.reps)")],
            items: items,
            split: combinedSplit,
            records: 0,
            streak: streak,
            name: firstName(profile.name),
            seed: String(Int64(day))
        )
    }

    // MARK: - CoreGraphics Renderer (All 6 Styles)

    public static func render(style: CardStyle, model: CardModel, theme: CardTheme) -> UIImage {
        switch style {
        case .aura: return renderAura(model, theme)
        case .noir: return renderNoir(model, theme)
        case .receipt: return renderReceipt(model)
        case .poster: return renderPoster(model, theme)
        case .radar: return renderRadarSticker(model, theme)
        case .pill: return renderPillSticker(model, theme)
        }
    }

    private static func makeRenderer(size: CGSize) -> UIGraphicsImageRenderer {
        let fmt = UIGraphicsImageRendererFormat()
        fmt.scale = 1.0
        fmt.opaque = false
        return UIGraphicsImageRenderer(size: size, format: fmt)
    }

    private static func drawRadialGlow(_ cg: CGContext, center: CGPoint, radius: CGFloat, hex: String, alpha: CGFloat) {
        let colors = [UIColor(hex: hex, alpha: alpha).cgColor, UIColor(hex: hex, alpha: 0).cgColor] as CFArray
        guard let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 1]) else { return }
        cg.drawRadialGradient(grad, startCenter: center, startRadius: 0, endCenter: center, endRadius: radius, options: [.drawsAfterEndLocation])
    }

    private static func fitFont(text: String, maxSize: CGFloat, minSize: CGFloat, weight: UIFont.Weight, maxWidth: CGFloat, mono: Bool = false) -> UIFont {
        var sz = maxSize
        while sz > minSize {
            let font = mono ? UIFont.monospacedSystemFont(ofSize: sz, weight: weight) : UIFont.systemFont(ofSize: sz, weight: weight)
            let w = (text as NSString).size(withAttributes: [.font: font]).width
            if w <= maxWidth { return font }
            sz -= 4
        }
        return mono ? UIFont.monospacedSystemFont(ofSize: minSize, weight: weight) : UIFont.systemFont(ofSize: minSize, weight: weight)
    }

    private static func drawText(_ text: String, at point: CGPoint, font: UIFont, color: UIColor, alignment: NSTextAlignment = .left, maxWidth: CGFloat = 960, maxLines: Int = 1) {
        let para = NSMutableParagraphStyle()
        para.alignment = alignment
        para.lineBreakMode = .byTruncatingTail
        let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color, .paragraphStyle: para]
        let rect: CGRect
        switch alignment {
        case .left: rect = CGRect(x: point.x, y: point.y, width: maxWidth, height: font.lineHeight * CGFloat(maxLines) + 8)
        case .right: rect = CGRect(x: point.x - maxWidth, y: point.y, width: maxWidth, height: font.lineHeight * CGFloat(maxLines) + 8)
        default: rect = CGRect(x: point.x - maxWidth / 2, y: point.y, width: maxWidth, height: font.lineHeight * CGFloat(maxLines) + 8)
        }
        (text as NSString).draw(with: rect, options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine], attributes: attrs, context: nil)
    }

    private static func drawRadarHex(_ cg: CGContext, center: CGPoint, radius: CGFloat, split: [SplitGroup: Double], accentHex: String, gridColor: UIColor, labelColor: UIColor?, strokeWidth: CGFloat = 6) {
        let count = SplitGroup.allCases.count
        func angle(_ i: Int) -> CGFloat { -.pi * 2 / 3 + CGFloat(i) * .pi / 3 }
        func pt(_ i: Int, _ r: CGFloat) -> CGPoint {
            CGPoint(x: center.x + cos(angle(i)) * r, y: center.y + sin(angle(i)) * r)
        }

        cg.saveGState()
        cg.setStrokeColor(gridColor.cgColor)
        cg.setLineWidth(2)
        for ring in 1...5 {
            let r = radius * CGFloat(ring) / 5.0
            cg.beginPath()
            for i in 0..<count {
                let p = pt(i, r)
                if i == 0 { cg.move(to: p) } else { cg.addLine(to: p) }
            }
            cg.closePath()
            cg.strokePath()
        }
        for i in 0..<count {
            cg.move(to: center)
            cg.addLine(to: pt(i, radius))
            cg.strokePath()
        }

        let maxVal = max(1.0, split.values.max() ?? 1.0)
        let poly = CGMutablePath()
        for (i, g) in SplitGroup.allCases.enumerated() {
            let frac = max(0.05, CGFloat((split[g] ?? 0) / maxVal))
            let p = pt(i, radius * frac)
            if i == 0 { poly.move(to: p) } else { poly.addLine(to: p) }
        }
        poly.closeSubpath()

        cg.saveGState()
        cg.addPath(poly)
        cg.clip()
        let fillColors = [UIColor(hex: accentHex, alpha: 0.05).cgColor, UIColor(hex: accentHex, alpha: 0.38).cgColor] as CFArray
        if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: fillColors, locations: [0, 1]) {
            cg.drawRadialGradient(grad, startCenter: center, startRadius: 0, endCenter: center, endRadius: radius, options: [.drawsAfterEndLocation])
        }
        cg.restoreGState()

        cg.saveGState()
        cg.setShadow(offset: .zero, blur: 18, color: UIColor(hex: accentHex, alpha: 0.55).cgColor)
        cg.addPath(poly)
        cg.setStrokeColor(UIColor(hex: accentHex).cgColor)
        cg.setLineWidth(strokeWidth)
        cg.setLineJoin(.round)
        cg.strokePath()
        cg.restoreGState()

        if let labelColor {
            let font = UIFont.systemFont(ofSize: 44, weight: .regular)
            for (i, g) in SplitGroup.allCases.enumerated() {
                let a = angle(i)
                let ca = cos(a)
                let sa = sin(a)
                if abs(ca) > 0.9 {
                    let p = pt(i, radius + 26)
                    let align: NSTextAlignment = ca > 0 ? .left : .right
                    drawText(g.rawValue, at: CGPoint(x: p.x, y: p.y - font.lineHeight / 2), font: font, color: labelColor, alignment: align, maxWidth: 240)
                } else {
                    let p = pt(i, radius + 58)
                    drawText(g.rawValue, at: CGPoint(x: p.x, y: p.y - font.lineHeight / 2 + sa * 4), font: font, color: labelColor, alignment: .center, maxWidth: 260)
                }
            }
        }
        cg.restoreGState()
    }

    // 1. Aura (1080 x 1230)
    private static func renderAura(_ m: CardModel, _ t: CardTheme) -> UIImage {
        let size = CGSize(width: 1080, height: 1230)
        return makeRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let rect = CGRect(origin: .zero, size: size)
            let clipPath = UIBezierPath(roundedRect: rect, cornerRadius: 72)
            cg.addPath(clipPath.cgPath)
            cg.clip()

            UIColor(hex: "#07070a").setFill()
            cg.fill(rect)

            let c0 = t.colorsHex[safe: 0] ?? t.accentHex
            let c1 = t.colorsHex[safe: 1] ?? t.accentHex
            let c2 = t.colorsHex[safe: 2] ?? t.accentHex
            drawRadialGlow(cg, center: CGPoint(x: 120, y: 80), radius: 760, hex: c0, alpha: 0.95)
            drawRadialGlow(cg, center: CGPoint(x: 1000, y: 520), radius: 700, hex: c1, alpha: 0.80)
            drawRadialGlow(cg, center: CGPoint(x: 320, y: 1240), radius: 760, hex: c2, alpha: 0.85)

            UIColor(red: 12/255, green: 12/255, blue: 16/255, alpha: 0.42).setFill()
            cg.fill(rect)

            // Glass sheen
            let sheen = [UIColor.white.withAlphaComponent(0.16).cgColor, UIColor.white.withAlphaComponent(0.04).cgColor, UIColor.white.withAlphaComponent(0.02).cgColor] as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: sheen, locations: [0, 0.45, 1]) {
                cg.drawLinearGradient(grad, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
            }

            let pad: CGFloat = 76
            drawText(m.kicker.uppercased(), at: CGPoint(x: pad, y: 76), font: .systemFont(ofSize: 30, weight: .bold), color: UIColor(hex: t.accentHex))
            drawText(m.date, at: CGPoint(x: size.width - pad, y: 76), font: .systemFont(ofSize: 30, weight: .medium), color: UIColor.white.withAlphaComponent(0.7), alignment: .right)

            let titleFont = fitFont(text: m.title, maxSize: 84, minSize: 56, weight: .bold, maxWidth: size.width - pad * 2)
            drawText(m.title, at: CGPoint(x: pad, y: 128), font: titleFont, color: .white, maxWidth: size.width - pad * 2, maxLines: 2)

            let heroFont = fitFont(text: m.heroValue, maxSize: 150, minSize: 80, weight: .heavy, maxWidth: size.width - pad * 2)
            drawText(m.heroValue, at: CGPoint(x: pad, y: 270), font: heroFont, color: .white, maxWidth: size.width - pad * 2)
            drawText(m.heroLabel, at: CGPoint(x: pad, y: 446), font: .systemFont(ofSize: 34, weight: .medium), color: UIColor.white.withAlphaComponent(0.68))

            // 3-col divider stats
            let statY: CGFloat = 532
            cg.setStrokeColor(UIColor.white.withAlphaComponent(0.16).cgColor)
            cg.setLineWidth(2)
            cg.move(to: CGPoint(x: pad, y: statY))
            cg.addLine(to: CGPoint(x: size.width - pad, y: statY))
            cg.strokePath()

            let colW = (size.width - pad * 2) / 3
            for (i, st) in m.stats.prefix(3).enumerated() {
                let x = pad + CGFloat(i) * colW
                drawText(st.0, at: CGPoint(x: x, y: statY + 26), font: .systemFont(ofSize: 28, weight: .medium), color: UIColor.white.withAlphaComponent(0.6), maxWidth: colW - 12)
                drawText(st.1, at: CGPoint(x: x, y: statY + 66), font: .systemFont(ofSize: 48, weight: .bold), color: .white, maxWidth: colW - 12)
            }

            // Exercise items
            let listY: CGFloat = 710
            let shown = Array(m.items.prefix(5))
            for (i, item) in shown.enumerated() {
                let y = listY + CGFloat(i) * 62
                drawText(item.0, at: CGPoint(x: pad, y: y), font: .systemFont(ofSize: 32, weight: .medium), color: UIColor.white.withAlphaComponent(0.9), maxWidth: 620)
                drawText(item.1, at: CGPoint(x: size.width - pad, y: y), font: .monospacedDigitSystemFont(ofSize: 32, weight: .semibold), color: UIColor(hex: t.accentHex), alignment: .right, maxWidth: 320)
            }
            if m.items.count > 5 {
                drawText("+\(m.items.count - 5) more", at: CGPoint(x: pad, y: listY + CGFloat(shown.count) * 62), font: .systemFont(ofSize: 28, weight: .medium), color: UIColor.white.withAlphaComponent(0.55))
            }

            // Footer
            let footY = size.height - 96
            let streakText = m.streak > 0 ? "\(m.streak)-week streak" : "HEVY"
            drawText(streakText, at: CGPoint(x: pad, y: footY), font: .systemFont(ofSize: 30, weight: .semibold), color: UIColor(hex: t.accentHex))
            drawText(m.name.isEmpty ? "HEVY" : "\(m.name) · HEVY", at: CGPoint(x: size.width - pad, y: footY), font: .systemFont(ofSize: 30, weight: .medium), color: UIColor.white.withAlphaComponent(0.65), alignment: .right)

            // Border
            cg.setStrokeColor(UIColor.white.withAlphaComponent(0.22).cgColor)
            cg.setLineWidth(4)
            cg.addPath(UIBezierPath(roundedRect: rect.insetBy(dx: 2, dy: 2), cornerRadius: 70).cgPath)
            cg.strokePath()
        }
    }

    // 2. Noir (1080 x 1350)
    private static func renderNoir(_ m: CardModel, _ t: CardTheme) -> UIImage {
        let size = CGSize(width: 1080, height: 1350)
        return makeRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let rect = CGRect(origin: .zero, size: size)
            cg.addPath(UIBezierPath(roundedRect: rect, cornerRadius: 72).cgPath)
            cg.clip()

            UIColor.black.setFill()
            cg.fill(rect)
            drawRadialGlow(cg, center: CGPoint(x: size.width, y: 0), radius: 700, hex: t.accentHex, alpha: 0.22)

            let pad: CGFloat = 80
            drawText("\(m.kicker.uppercased()) · \(m.date.uppercased())", at: CGPoint(x: pad, y: 86), font: .systemFont(ofSize: 28, weight: .bold), color: UIColor(hex: t.accentHex))
            let titleFont = fitFont(text: m.title, maxSize: 104, minSize: 60, weight: .heavy, maxWidth: size.width - pad * 2)
            drawText(m.title, at: CGPoint(x: pad, y: 146), font: titleFont, color: .white, maxWidth: size.width - pad * 2, maxLines: 2)

            let heroFont = fitFont(text: m.heroValue, maxSize: 210, minSize: 100, weight: .black, maxWidth: size.width - pad * 2)
            drawText(m.heroValue, at: CGPoint(x: pad, y: 360), font: heroFont, color: .white, maxWidth: size.width - pad * 2)
            drawText(m.heroLabel.uppercased(), at: CGPoint(x: pad, y: 600), font: .systemFont(ofSize: 28, weight: .semibold), color: UIColor.white.withAlphaComponent(0.5))

            var rowY: CGFloat = 710
            for st in m.stats.prefix(3) {
                cg.setStrokeColor(UIColor.white.withAlphaComponent(0.14).cgColor)
                cg.setLineWidth(2)
                cg.move(to: CGPoint(x: pad, y: rowY))
                cg.addLine(to: CGPoint(x: size.width - pad, y: rowY))
                cg.strokePath()
                drawText(st.0, at: CGPoint(x: pad, y: rowY + 30), font: .systemFont(ofSize: 34, weight: .medium), color: UIColor.white.withAlphaComponent(0.55))
                drawText(st.1, at: CGPoint(x: size.width - pad, y: rowY + 24), font: .systemFont(ofSize: 48, weight: .bold), color: .white, alignment: .right)
                rowY += 104
            }

            let joined = m.items.map(\.0).joined(separator: " · ")
            if !joined.isEmpty {
                drawText(joined, at: CGPoint(x: pad, y: 1090), font: .systemFont(ofSize: 28, weight: .regular), color: UIColor.white.withAlphaComponent(0.48), maxWidth: size.width - pad * 2, maxLines: 2)
            }

            let footY = size.height - 96
            drawText(m.streak > 0 ? "\(m.streak)-week streak" : "HEVY", at: CGPoint(x: pad, y: footY), font: .systemFont(ofSize: 28, weight: .bold), color: UIColor(hex: t.accentHex))
            drawText(m.name.isEmpty ? "HEVY" : m.name.uppercased(), at: CGPoint(x: size.width - pad, y: footY), font: .systemFont(ofSize: 28, weight: .semibold), color: UIColor.white.withAlphaComponent(0.5), alignment: .right)

            cg.setStrokeColor(UIColor.white.withAlphaComponent(0.14).cgColor)
            cg.setLineWidth(3)
            cg.addPath(UIBezierPath(roundedRect: rect.insetBy(dx: 1.5, dy: 1.5), cornerRadius: 70).cgPath)
            cg.strokePath()
        }
    }

    // 3. Receipt (820 x dynamic height)
    private static func renderReceipt(_ m: CardModel) -> UIImage {
        let w: CGFloat = 820
        let pad: CGFloat = 40
        let overflow = m.items.count > 6 ? m.items.count - 5 : 0
        let shown = overflow > 0 ? Array(m.items.prefix(5)) : m.items
        let hasTail = m.streak > 0 || !m.name.isEmpty
        let innerH = 662 + max(1, shown.count) * 44 + (overflow > 0 ? 42 : 0) + (hasTail ? 38 : 0) + 56
        let totalH = CGFloat(innerH) + pad * 2
        let size = CGSize(width: w, height: totalH)

        return makeRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let ink = UIColor(hex: "#1b1a17")
            let soft = UIColor(hex: "#1b1a17", alpha: 0.55)
            let paper = UIColor(hex: "#f7f4ec")

            // Serrated receipt silhouette
            let tooth: CGFloat = 22
            let toothH: CGFloat = 15.4
            let left: CGFloat = pad
            let right: CGFloat = w - pad
            let top: CGFloat = pad
            let bottom: CGFloat = totalH - pad
            let p = CGMutablePath()
            p.move(to: CGPoint(x: left, y: top + toothH))
            var x = left
            while x < right {
                let nx = min(right, x + tooth)
                p.addLine(to: CGPoint(x: (x + nx) / 2, y: top))
                p.addLine(to: CGPoint(x: nx, y: top + toothH))
                x = nx
            }
            p.addLine(to: CGPoint(x: right, y: bottom - toothH))
            x = right
            while x > left {
                let nx = max(left, x - tooth)
                p.addLine(to: CGPoint(x: (x + nx) / 2, y: bottom))
                p.addLine(to: CGPoint(x: nx, y: bottom - toothH))
                x = nx
            }
            p.closeSubpath()

            cg.saveGState()
            cg.setShadow(offset: CGSize(width: 0, height: 14), blur: 32, color: UIColor.black.withAlphaComponent(0.32).cgColor)
            cg.addPath(p)
            cg.setFillColor(paper.cgColor)
            cg.fillPath()
            cg.restoreGState()

            let lx = left + 48
            let rx = right - 48
            let cw = rx - lx
            var y = top + 64

            drawText("HEVY GYM RECEIPT", at: CGPoint(x: w / 2, y: y), font: .monospacedSystemFont(ofSize: 34, weight: .bold), color: ink, alignment: .center, maxWidth: cw)
            y += 50
            let alnum = m.seed.filter { $0.isLetter || $0.isNumber }.uppercased()
            let suffix = String(alnum.suffix(6))
            let paddedNo = String(repeating: "0", count: max(0, 6 - suffix.count)) + suffix
            drawText("NO.\(paddedNo)   \(m.date.uppercased())", at: CGPoint(x: w / 2, y: y), font: .monospacedSystemFont(ofSize: 22, weight: .regular), color: soft, alignment: .center, maxWidth: cw)
            y += 46

            func dashRule(_ yy: CGFloat) {
                cg.saveGState()
                cg.setStrokeColor(soft.cgColor)
                cg.setLineWidth(2)
                cg.setLineDash(phase: 0, lengths: [10, 8])
                cg.move(to: CGPoint(x: lx, y: yy))
                cg.addLine(to: CGPoint(x: rx, y: yy))
                cg.strokePath()
                cg.restoreGState()
            }

            dashRule(y)
            y += 28
            drawText(m.title.uppercased(), at: CGPoint(x: lx, y: y), font: .monospacedSystemFont(ofSize: 32, weight: .bold), color: ink, maxWidth: cw)
            y += 56

            if shown.isEmpty {
                drawText("REST & RECOVERY", at: CGPoint(x: lx, y: y), font: .monospacedSystemFont(ofSize: 24, weight: .regular), color: soft, maxWidth: cw)
                y += 44
            } else {
                for item in shown {
                    drawText(item.0.uppercased(), at: CGPoint(x: lx, y: y), font: .monospacedSystemFont(ofSize: 24, weight: .regular), color: ink, maxWidth: cw - 200)
                    drawText(item.1.uppercased(), at: CGPoint(x: rx, y: y), font: .monospacedSystemFont(ofSize: 24, weight: .semibold), color: ink, alignment: .right, maxWidth: 220)
                    y += 44
                }
                if overflow > 0 {
                    drawText("+\(overflow) MORE", at: CGPoint(x: lx, y: y), font: .monospacedSystemFont(ofSize: 22, weight: .regular), color: soft, maxWidth: cw)
                    y += 42
                }
            }

            y += 14
            dashRule(y)
            y += 26

            for st in m.stats.prefix(3) {
                drawText(st.0.uppercased(), at: CGPoint(x: lx, y: y), font: .monospacedSystemFont(ofSize: 24, weight: .regular), color: soft, maxWidth: 260)
                drawText(st.1.uppercased(), at: CGPoint(x: rx, y: y), font: .monospacedSystemFont(ofSize: 24, weight: .semibold), color: ink, alignment: .right, maxWidth: 280)
                y += 40
            }

            y += 14
            dashRule(y)
            y += 28
            drawText("TOTAL \(m.heroLabel.uppercased())", at: CGPoint(x: lx, y: y + 8), font: .monospacedSystemFont(ofSize: 24, weight: .bold), color: ink, maxWidth: 320)
            drawText(m.heroValue.uppercased(), at: CGPoint(x: rx, y: y), font: .monospacedSystemFont(ofSize: 40, weight: .heavy), color: ink, alignment: .right, maxWidth: 340)
            y += 74

            // Deterministic FNV-1a + Murmur3 barcode
            var h: UInt32 = 2166136261
            for u in m.seed.utf16 {
                h = (h ^ UInt32(u)) &* 16777619
            }
            func nextRand() -> Double {
                h = (h ^ (h >> 15)) &* 2246822507
                h = (h ^ (h >> 13)) &* 3266489909
                h = h ^ (h >> 16)
                return Double(h) / 4294967296.0
            }
            var bx = lx + 20
            let bxEnd = rx - 20
            cg.setFillColor(ink.cgColor)
            while bx < bxEnd {
                let bw = CGFloat(2 + Int(floor(nextRand() * 3.0)) * 2)
                if nextRand() > 0.35 && bx + bw <= bxEnd {
                    cg.fill(CGRect(x: bx, y: y, width: bw, height: 86))
                }
                bx += bw + CGFloat(3 + Int(floor(nextRand() * 3.0)) * 2)
            }
            y += 110

            drawText("THANK YOU FOR LIFTING", at: CGPoint(x: w / 2, y: y), font: .monospacedSystemFont(ofSize: 24, weight: .bold), color: ink, alignment: .center, maxWidth: cw)
            if hasTail {
                y += 38
                var bits: [String] = []
                if m.streak > 0 { bits.append("\(m.streak) WK STREAK") }
                if !m.name.isEmpty { bits.append(m.name.uppercased()) }
                drawText(bits.joined(separator: " · "), at: CGPoint(x: w / 2, y: y), font: .monospacedSystemFont(ofSize: 20, weight: .regular), color: soft, alignment: .center, maxWidth: cw)
            }
        }
    }

    // 4. Poster (1080 x 1350)
    private static func renderPoster(_ m: CardModel, _ t: CardTheme) -> UIImage {
        let size = CGSize(width: 1080, height: 1350)
        return makeRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let rect = CGRect(origin: .zero, size: size)
            cg.addPath(UIBezierPath(roundedRect: rect, cornerRadius: 72).cgPath)
            cg.clip()

            UIColor(hex: t.accentHex).setFill()
            cg.fill(rect)

            let sheen = [UIColor.white.withAlphaComponent(0.22).cgColor, UIColor.clear.cgColor, UIColor.black.withAlphaComponent(0.18).cgColor] as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: sheen, locations: [0, 0.5, 1]) {
                cg.drawLinearGradient(grad, start: .zero, end: CGPoint(x: size.width, y: size.height), options: [])
            }

            let inkHex = ThemeEngine.wcagInkOn(t.accentHex)
            let ink = UIColor(hex: inkHex)
            let inkSoft = UIColor(hex: inkHex, alpha: 0.65)

            // Faint decorative radar in bottom-right
            drawRadarHex(cg, center: CGPoint(x: 880, y: 880), radius: 340, split: m.split, accentHex: inkHex, gridColor: UIColor(hex: inkHex, alpha: 0.14), labelColor: nil, strokeWidth: 4)

            let pad: CGFloat = 78
            drawText("\(m.kicker.uppercased()) · \(m.date.uppercased())", at: CGPoint(x: pad, y: 84), font: .systemFont(ofSize: 30, weight: .bold), color: inkSoft)

            let titleFont = fitFont(text: m.title.uppercased(), maxSize: 160, minSize: 76, weight: .black, maxWidth: size.width - pad * 2)
            drawText(m.title.uppercased(), at: CGPoint(x: pad, y: 150), font: titleFont, color: ink, maxWidth: size.width - pad * 2, maxLines: 3)

            let heroFont = fitFont(text: m.heroValue, maxSize: 150, minSize: 80, weight: .black, maxWidth: size.width - pad * 2)
            drawText(m.heroValue, at: CGPoint(x: pad, y: 740), font: heroFont, color: ink, maxWidth: size.width - pad * 2)
            drawText(m.heroLabel.uppercased(), at: CGPoint(x: pad, y: 920), font: .systemFont(ofSize: 30, weight: .bold), color: inkSoft)

            let colW = (size.width - pad * 2) / 3
            for (i, st) in m.stats.prefix(3).enumerated() {
                let x = pad + CGFloat(i) * colW
                drawText(st.0.uppercased(), at: CGPoint(x: x, y: 1040), font: .systemFont(ofSize: 26, weight: .bold), color: inkSoft, maxWidth: colW - 10)
                drawText(st.1, at: CGPoint(x: x, y: 1080), font: .systemFont(ofSize: 48, weight: .black), color: ink, maxWidth: colW - 10)
            }

            let footY = size.height - 96
            drawText(m.streak > 0 ? "\(m.streak)-WEEK STREAK" : "HEVY", at: CGPoint(x: pad, y: footY), font: .systemFont(ofSize: 28, weight: .heavy), color: ink)
            drawText(m.name.isEmpty ? "HEVY" : "\(m.name.uppercased()) · HEVY", at: CGPoint(x: size.width - pad, y: footY), font: .systemFont(ofSize: 28, weight: .bold), color: inkSoft, alignment: .right)
        }
    }

    // 5. Radar Sticker (1080 x 1060, transparent PNG)
    private static func renderRadarSticker(_ m: CardModel, _ t: CardTheme) -> UIImage {
        let size = CGSize(width: 1080, height: 1060)
        return makeRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let isLight = t.ink == .light
            let textCol = isLight ? UIColor.white : UIColor(hex: "#0b0b0c")
            let subCol = isLight ? UIColor.white.withAlphaComponent(0.92) : UIColor(hex: "#0b0b0c", alpha: 0.85)
            let gridCol = isLight ? UIColor.white.withAlphaComponent(0.16) : UIColor(hex: "#0b0b0c", alpha: 0.16)
            let shadowCol = isLight ? UIColor.black.withAlphaComponent(0.35) : UIColor.white.withAlphaComponent(0.35)

            cg.saveGState()
            cg.setShadow(offset: .zero, blur: 14, color: shadowCol.cgColor)
            for (i, st) in m.stats.prefix(3).enumerated() {
                let x: CGFloat = 540 + CGFloat(i - 1) * 350
                drawText(st.0, at: CGPoint(x: x, y: 50), font: .systemFont(ofSize: 46, weight: .regular), color: subCol, alignment: .center, maxWidth: 320)
                let isPR = st.0 == "Records" && m.records > 0
                let valX = isPR ? x - 26 : x
                drawText(st.1, at: CGPoint(x: valX, y: 112), font: .systemFont(ofSize: 60, weight: .semibold), color: textCol, alignment: .center, maxWidth: 320)
                if isPR {
                    let medalCenter = CGPoint(x: valX + 54, y: 146)
                    cg.setFillColor(UIColor(hex: "#f2b622").cgColor)
                    cg.fillEllipse(in: CGRect(x: medalCenter.x - 22, y: medalCenter.y - 22, width: 44, height: 44))
                    cg.setFillColor(UIColor(hex: "#ffe58a").cgColor)
                    cg.fillEllipse(in: CGRect(x: medalCenter.x - 14, y: medalCenter.y - 14, width: 28, height: 28))
                }
            }
            cg.restoreGState()

            drawRadarHex(cg, center: CGPoint(x: 540, y: 620), radius: 300, split: m.split, accentHex: t.accentHex, gridColor: gridCol, labelColor: subCol)
        }
    }

    // 6. Pill Sticker (1080 x 400, transparent PNG)
    private static func renderPillSticker(_ m: CardModel, _ t: CardTheme) -> UIImage {
        let size = CGSize(width: 1080, height: 400)
        return makeRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let capsule = CGRect(x: 40, y: 60, width: 1000, height: 280)
            let path = UIBezierPath(roundedRect: capsule, cornerRadius: 140)

            cg.saveGState()
            cg.setShadow(offset: CGSize(width: 0, height: 14), blur: 40, color: UIColor.black.withAlphaComponent(0.35).cgColor)
            cg.addPath(path.cgPath)
            cg.setFillColor(UIColor(red: 16/255, green: 16/255, blue: 20/255, alpha: 0.86).cgColor)
            cg.fillPath()
            cg.restoreGState()

            cg.saveGState()
            cg.addPath(path.cgPath)
            cg.clip()
            let sheen = [UIColor.white.withAlphaComponent(0.18).cgColor, UIColor.clear.cgColor] as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: sheen, locations: [0, 0.5]) {
                cg.drawLinearGradient(grad, start: CGPoint(x: 0, y: capsule.minY), end: CGPoint(x: 0, y: capsule.maxY), options: [])
            }
            cg.restoreGState()

            cg.setStrokeColor(UIColor.white.withAlphaComponent(0.22).cgColor)
            cg.setLineWidth(3)
            cg.addPath(path.cgPath)
            cg.strokePath()

            // Left badge circle
            let circleRect = CGRect(x: 80, y: 100, width: 200, height: 200)
            cg.saveGState()
            cg.addEllipse(in: circleRect)
            cg.clip()
            let c0 = t.colorsHex[safe: 0] ?? t.accentHex
            let badgeCols = [UIColor(hex: c0).cgColor, UIColor(hex: t.accentHex).cgColor] as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: badgeCols, locations: [0, 1]) {
                cg.drawLinearGradient(grad, start: circleRect.origin, end: CGPoint(x: circleRect.maxX, y: circleRect.maxY), options: [])
            }
            cg.restoreGState()

            // Checkmark inside circle
            let checkInk = UIColor(hex: ThemeEngine.wcagInkOn(t.accentHex))
            cg.setStrokeColor(checkInk.cgColor)
            cg.setLineWidth(18)
            cg.setLineCap(.round)
            cg.setLineJoin(.round)
            cg.move(to: CGPoint(x: 138, y: 204))
            cg.addLine(to: CGPoint(x: 170, y: 236))
            cg.addLine(to: CGPoint(x: 230, y: 166))
            cg.strokePath()

            // Right text
            let tx: CGFloat = 318
            let maxW: CGFloat = 680
            drawText(m.kicker.uppercased(), at: CGPoint(x: tx, y: 106), font: .systemFont(ofSize: 26, weight: .bold), color: UIColor(hex: t.accentHex), maxWidth: maxW)
            let titleFont = fitFont(text: m.title, maxSize: 64, minSize: 42, weight: .bold, maxWidth: maxW)
            drawText(m.title, at: CGPoint(x: tx, y: 146), font: titleFont, color: .white, maxWidth: maxW)

            var bits: [String] = []
            if m.heroValue.range(of: #"\D"#, options: .regularExpression) != nil {
                bits.append(m.heroValue)
            }
            for st in m.stats {
                if st.1 == "0" || st.1 == "—" { continue }
                if st.0 == "Time" {
                    bits.append(st.1)
                } else {
                    bits.append("\(st.1) \(st.0.lowercased())")
                }
            }
            drawText(bits.prefix(3).joined(separator: " · "), at: CGPoint(x: tx, y: 238), font: .systemFont(ofSize: 34, weight: .medium), color: UIColor.white.withAlphaComponent(0.75), maxWidth: maxW)
        }
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
