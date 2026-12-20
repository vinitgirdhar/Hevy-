import SwiftUI

// MARK: - Anatomy Bundle Loader

public struct AnatomyPart: Codable, Sendable {
    public let slug: String
    public let paths: [String]
}

public struct AnatomySide: Codable, Sendable {
    public let viewBox: [Double] // [minX, minY, width, height]
    public let parts: [AnatomyPart]
}

public struct RegionFigureData: Codable, Sendable {
    public let frame: String
    public let shapes: [String: [String]]
}

public struct BodyAnatomyBundle: Codable, Sendable {
    public let maleFront: AnatomySide
    public let maleBack: AnatomySide
    public let femaleFront: AnatomySide
    public let femaleBack: AnatomySide
    public let regionFigures: [String: RegionFigureData]
}

public final class BodyAnatomyStore: Sendable {
    public static let shared = BodyAnatomyStore()
    public let bundle: BodyAnatomyBundle?

    private init() {
        if let url = Bundle.main.url(forResource: "body_anatomy", withExtension: "json"),
           let data = try? Data(contentsOf: url),
           let decoded = try? JSONDecoder().decode(BodyAnatomyBundle.self, from: data) {
            self.bundle = decoded
        } else {
            self.bundle = nil
        }
    }

    public func side(model: BodyModel, back: Bool) -> AnatomySide? {
        guard let bundle else { return nil }
        switch (model, back) {
        case (.male, false): return bundle.maleFront
        case (.male, true): return bundle.maleBack
        case (.female, false): return bundle.femaleFront
        case (.female, true): return bundle.femaleBack
        }
    }
}

// MARK: - Recovery & Visualization Color Math

public enum BodyMapMode: String, CaseIterable, Hashable, Sendable, Identifiable {
    case freshness
    case volume
    case load

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .freshness: "Muscle Freshness"
        case .volume: "Volume"
        case .load: "Muscular Load"
        }
    }
}

public enum BodyColors {
    /// Piecewise linear RGB matching `freshColor(pct)` in `BodyMap.tsx`.
    public static func freshColor(_ pct: Int) -> Color {
        let p = max(0.0, min(100.0, Double(pct)))
        let stops: [(Double, Double, Double, Double)] = [
            (0, 255, 69, 72),
            (50, 255, 176, 32),
            (80, 74, 222, 128),
            (100, 52, 211, 120),
        ]
        for i in 0..<(stops.count - 1) {
            let a = stops[i]
            let b = stops[i + 1]
            if p <= b.0 {
                let t = (p - a.0) / max(0.001, b.0 - a.0)
                let r = (a.1 + (b.1 - a.1) * t) / 255.0
                let g = (a.2 + (b.2 - a.2) * t) / 255.0
                let bl = (a.3 + (b.3 - a.3) * t) / 255.0
                return Color(red: r, green: g, blue: bl)
            }
        }
        return Color(red: 52/255, green: 211/255, blue: 120/255)
    }

    public static func stateColor(_ state: MuscleState, palette: AppPalette) -> Color {
        switch state {
        case .recovered: palette.good
        case .fatigued: palette.warn
        case .depleted: palette.bad
        case .fresh: palette.text3
        }
    }

    public static func muscleColor(_ status: MuscleStatus, mode: BodyMapMode, maxLoad: Int, accent: Color) -> Color? {
        switch mode {
        case .freshness:
            return status.state == .fresh ? nil : freshColor(status.pct)
        case .volume:
            let v = min(1.0, status.weeklySets / 16.0)
            return v > 0 ? accent.opacity(0.25 + 0.75 * v) : nil
        case .load:
            let v = maxLoad > 0 ? Double(status.weeklyLoad) / Double(maxLoad) : 0
            return v > 0 ? accent.opacity(0.25 + 0.75 * v) : nil
        }
    }

    public static let focusCenter: [MuscleId: (CGFloat, CGFloat)] = [
        .chest: (0.5, 0.2),
        .deltoids: (0.3, 0.18),
        .triceps: (0.28, 0.25),
        .upperBack: (0.5, 0.22),
        .trapezius: (0.5, 0.15),
        .biceps: (0.28, 0.25),
        .forearm: (0.22, 0.35),
        .lowerBack: (0.5, 0.33),
        .quadriceps: (0.5, 0.55),
        .hamstring: (0.5, 0.6),
        .gluteal: (0.5, 0.44),
        .adductors: (0.5, 0.52),
        .calves: (0.5, 0.77),
        .abs: (0.5, 0.3),
        .obliques: (0.5, 0.3),
    ]
}

// MARK: - Single Interactive Anatomy Side Canvas

public struct AnatomyFigureCanvas: View {
    public let side: AnatomySide
    public let colors: [MuscleId: Color]
    public let muscleFill: Color
    public let jointFill: Color
    public let strokeColor: Color
    public let strokeWidth: CGFloat
    public let onTapMuscle: ((MuscleId) -> Void)?

    public init(
        side: AnatomySide,
        colors: [MuscleId: Color],
        muscleFill: Color,
        jointFill: Color,
        strokeColor: Color,
        strokeWidth: CGFloat = 4,
        onTapMuscle: ((MuscleId) -> Void)? = nil
    ) {
        self.side = side
        self.colors = colors
        self.muscleFill = muscleFill
        self.jointFill = jointFill
        self.strokeColor = strokeColor
        self.strokeWidth = strokeWidth
        self.onTapMuscle = onTapMuscle
    }

    public var body: some View {
        GeometryReader { geo in
            let vb = side.viewBox
            let vx = CGFloat(vb[0]), vy = CGFloat(vb[1]), vw = CGFloat(vb[2]), vh = CGFloat(vb[3])
            let scale = min(geo.size.width / vw, geo.size.height / vh)
            let dx = (geo.size.width - vw * scale) / 2.0 - vx * scale
            let dy = (geo.size.height - vh * scale) / 2.0 - vy * scale

            Canvas { ctx, _ in
                ctx.translateBy(x: dx, y: dy)
                ctx.scaleBy(x: scale, y: scale)

                for part in side.parts {
                    let muscleId = MuscleId(rawValue: part.slug)
                    let fillColor: Color = {
                        if let m = muscleId, let c = colors[m] { return c }
                        if muscleId != nil { return muscleFill }
                        return jointFill
                    }()
                    let isLit = muscleId.flatMap { colors[$0] } != nil

                    for d in part.paths {
                        let p = SVGPathParser.path(for: d)
                        ctx.fill(p, with: .color(fillColor))
                        // Subtle volume shading gradient on lit muscles
                        if isLit {
                            let bounds = p.boundingRect
                            if bounds.width > 1 && bounds.height > 1 {
                                ctx.fill(
                                    p,
                                    with: .linearGradient(
                                        Gradient(colors: [Color.white.opacity(0.22), Color.clear, Color.black.opacity(0.24)]),
                                        startPoint: CGPoint(x: bounds.minX, y: bounds.minY),
                                        endPoint: CGPoint(x: bounds.maxX, y: bounds.maxY)
                                    )
                                )
                            }
                        }
                        ctx.stroke(p, with: .color(strokeColor), lineWidth: strokeWidth)
                    }
                }
            }
            .contentShape(Rectangle())
            .gesture(
                SpatialTapGesture()
                    .onEnded { val in
                        guard let onTapMuscle else { return }
                        let svgPt = CGPoint(x: (val.location.x - dx) / scale, y: (val.location.y - dy) / scale)
                        // Hit-test tracked muscles first (reverse paint order)
                        for part in side.parts.reversed() {
                            guard let muscleId = MuscleId(rawValue: part.slug) else { continue }
                            for d in part.paths {
                                let cg = SVGPathParser.cgPath(for: d)
                                if cg.contains(svgPt) {
                                    Haptics.tap()
                                    onTapMuscle(muscleId)
                                    return
                                }
                            }
                        }
                        // Fallback nearest bounding box within 28 SVG units for thin muscles
                        var nearest: (MuscleId, CGFloat)?
                        for part in side.parts {
                            guard let muscleId = MuscleId(rawValue: part.slug) else { continue }
                            for d in part.paths {
                                let box = SVGPathParser.cgPath(for: d).boundingBoxOfPath
                                let cx = max(box.minX, min(svgPt.x, box.maxX))
                                let cy = max(box.minY, min(svgPt.y, box.maxY))
                                let dist = hypot(svgPt.x - cx, svgPt.y - cy)
                                if dist < 28 && (nearest == nil || dist < nearest!.1) {
                                    nearest = (muscleId, dist)
                                }
                            }
                        }
                        if let hit = nearest?.0 {
                            Haptics.tap()
                            onTapMuscle(hit)
                        }
                    }
            )
        }
    }
}

// MARK: - Full Dual-Side BodyMap Card

public struct BodyMapView: View {
    public let model: BodyModel
    public let colors: [MuscleId: Color]
    public let palette: AppPalette
    public let height: CGFloat
    public let onTapMuscle: ((MuscleId) -> Void)?

    public init(
        model: BodyModel,
        colors: [MuscleId: Color],
        palette: AppPalette,
        height: CGFloat = 330,
        onTapMuscle: ((MuscleId) -> Void)? = nil
    ) {
        self.model = model
        self.colors = colors
        self.palette = palette
        self.height = height
        self.onTapMuscle = onTapMuscle
    }

    public var body: some View {
        let front = BodyAnatomyStore.shared.side(model: model, back: false)
        let back = BodyAnatomyStore.shared.side(model: model, back: true)

        HStack(spacing: 7.2) {
            if let front {
                ZStack(alignment: .bottom) {
                    Ellipse()
                        .fill(Color.black.opacity(palette.isDark ? 0.45 : 0.12))
                        .frame(width: 81, height: 10.8)
                        .blur(radius: 4)
                    AnatomyFigureCanvas(
                        side: front,
                        colors: colors,
                        muscleFill: palette.bodyFill,
                        jointFill: palette.bodyJoint,
                        strokeColor: palette.bodyLine,
                        strokeWidth: 4,
                        onTapMuscle: onTapMuscle
                    )
                }
            }
            if let back {
                ZStack(alignment: .bottom) {
                    Ellipse()
                        .fill(Color.black.opacity(palette.isDark ? 0.45 : 0.12))
                        .frame(width: 81, height: 10.8)
                        .blur(radius: 4)
                    AnatomyFigureCanvas(
                        side: back,
                        colors: colors,
                        muscleFill: palette.bodyFill,
                        jointFill: palette.bodyJoint,
                        strokeColor: palette.bodyLine,
                        strokeWidth: 4,
                        onTapMuscle: onTapMuscle
                    )
                }
            }
        }
        .padding(.vertical, 16)
        .padding(.horizontal, 9)
        .frame(height: height)
        .background(
            RoundedRectangle(cornerRadius: 25.2, style: .continuous)
                .fill(
                    palette.isDark
                        ? AnyShapeStyle(RadialGradient(
                            colors: [Color(hex: "#2a2d35"), Color(hex: "#1a1b20"), Color(hex: "#111114")],
                            center: UnitPoint(x: 0.5, y: 0.38),
                            startRadius: 10,
                            endRadius: 260
                        ))
                        : AnyShapeStyle(palette.surface)
                )
        )
        .overlay(
            RoundedRectangle(cornerRadius: 25.2, style: .continuous)
                .strokeBorder(palette.sep, lineWidth: 0.5)
        )
    }
}

// MARK: - Cropped MiniBody & ExerciseThumb

public struct CroppedAnatomyThumb: View {
    public let model: BodyModel
    public let side: BodySide
    public let focus: (CGFloat, CGFloat)
    public let colors: [MuscleId: Color]
    public let palette: AppPalette
    public let size: CGSize

    public init(
        model: BodyModel,
        side: BodySide,
        focus: (CGFloat, CGFloat),
        colors: [MuscleId: Color],
        palette: AppPalette,
        size: CGSize = CGSize(width: 44, height: 52)
    ) {
        self.model = model
        self.side = side
        self.focus = focus
        self.colors = colors
        self.palette = palette
        self.size = size
    }

    public var body: some View {
        if let anatomy = BodyAnatomyStore.shared.side(model: model, back: side == .back) {
            Canvas { ctx, canvasSize in
                let vb = anatomy.viewBox
                let vx = CGFloat(vb[0]), vy = CGFloat(vb[1]), vw = CGFloat(vb[2]), vh = CGFloat(vb[3])
                // Crop box matching FigureThumb.tsx (60x64 inside 120x240 -> 50% width, 26.7% height)
                let cropW = vw * 0.50
                let cropH = vh * (64.0 / 240.0)
                let cropX = vx + focus.0 * vw - vw * (22.0 / 120.0)
                let cropY = vy + focus.1 * vh - vh * (26.0 / 240.0)

                let scale = min(canvasSize.width / cropW, canvasSize.height / cropH)
                let dx = (canvasSize.width - cropW * scale) / 2.0 - cropX * scale
                let dy = (canvasSize.height - cropH * scale) / 2.0 - cropY * scale

                ctx.translateBy(x: dx, y: dy)
                ctx.scaleBy(x: scale, y: scale)

                for part in anatomy.parts {
                    let m = MuscleId(rawValue: part.slug)
                    let fill = m.flatMap { colors[$0] } ?? palette.surface3
                    for d in part.paths {
                        let p = SVGPathParser.path(for: d)
                        ctx.fill(p, with: .color(fill))
                        ctx.stroke(p, with: .color(palette.surfaceSolid), lineWidth: 6)
                    }
                }
            }
            .frame(width: size.width, height: size.height)
            .clipped()
        } else {
            RoundedRectangle(cornerRadius: 9)
                .fill(palette.surface3)
                .frame(width: size.width, height: size.height)
        }
    }
}

public struct MiniBodyThumb: View {
    public let muscle: MuscleId
    public let color: Color?
    public let model: BodyModel
    public let palette: AppPalette
    public var size: CGSize = CGSize(width: 44, height: 52)

    public var body: some View {
        let prof = MuscleCatalog.profile(muscle)
        let focus = BodyColors.focusCenter[muscle] ?? (0.5, 0.35)
        let map: [MuscleId: Color] = color.map { [muscle: $0] } ?? [:]
        CroppedAnatomyThumb(model: model, side: prof.side, focus: focus, colors: map, palette: palette, size: size)
    }
}

public struct ExerciseAnatomyThumb: View {
    public let exercise: Exercise
    public let model: BodyModel
    public let palette: AppPalette
    public var size: CGSize = CGSize(width: 48, height: 56)

    public var body: some View {
        let primary = exercise.primary.first ?? .chest
        let prof = MuscleCatalog.profile(primary)
        let focus = BodyColors.focusCenter[primary] ?? (0.5, 0.35)
        var map: [MuscleId: Color] = [:]
        for m in exercise.secondary { map[m] = palette.accentColor.opacity(0.35) }
        for m in exercise.primary { map[m] = palette.accentColor }
        return CroppedAnatomyThumb(model: model, side: prof.side, focus: focus, colors: map, palette: palette, size: size)
    }
}

// MARK: - 5-Bar Muscle Meter

public struct Bars5View: View {
    public let pct: Int
    public let color: Color
    public let isFresh: Bool
    public let palette: AppPalette

    public var body: some View {
        let filled = isFresh ? 5 : max(1, Int(ceil(Double(pct) / 20.0)))
        HStack(spacing: 3.6) {
            ForEach(1...5, id: \.self) { i in
                let active = i <= filled
                let fill: Color = {
                    if isFresh { return palette.surface3 }
                    if !active { return palette.surface3 }
                    return i == filled ? color : color.opacity(0.55)
                }()
                RoundedRectangle(cornerRadius: 3.6, style: .continuous)
                    .fill(fill)
                    .frame(width: 8.1, height: 25.2)
            }
        }
    }
}

// MARK: - Sub-Region Anatomy Figure

public struct RegionFigureView: View {
    public let muscle: MuscleId
    public let shares: [RegionShare]
    public let color: Color
    public let palette: AppPalette

    public var body: some View {
        if let fig = BodyAnatomyStore.shared.bundle?.regionFigures[muscle.rawValue] {
            let top = max(0.0001, shares.map(\.share).max() ?? 0.0001)
            Canvas { ctx, size in
                let scale = min(size.width / 200.0, size.height / 150.0)
                let dx = (size.width - 200.0 * scale) / 2.0
                let dy = (size.height - 150.0 * scale) / 2.0
                ctx.translateBy(x: dx, y: dy)
                ctx.scaleBy(x: scale, y: scale)

                let framePath = SVGPathParser.path(for: fig.frame)
                ctx.fill(framePath, with: .color(palette.surface2.opacity(0.7)), style: FillStyle(eoFill: true))

                for share in shares {
                    guard let paths = fig.shapes[share.id] else { continue }
                    let fillColor = share.share > 0 ? color : palette.surface3
                    let opacity = share.share > 0 ? (0.14 + 0.86 * pow(share.share / top, 1.6)) : 1.0
                    for d in paths {
                        let p = SVGPathParser.path(for: d)
                        ctx.fill(p, with: .color(fillColor.opacity(opacity)))
                        ctx.stroke(p, with: .color(palette.surfaceSolid), lineWidth: 2)
                    }
                }
            }
            .frame(width: 135, height: 101.7)
        }
    }
}
