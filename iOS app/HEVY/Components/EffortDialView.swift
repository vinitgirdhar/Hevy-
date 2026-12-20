import SwiftUI

public struct EffortDialView: View {
    public let value: Int?
    public let palette: AppPalette
    public let onSelect: (Int) -> Void

    private let size: CGFloat = 232
    private let strokeWidth: CGFloat = 24

    public var body: some View {
        let active = value ?? 0
        let meta = value.map { EffortCatalog.meta($0) }

        VStack(spacing: 10.8) {
            ZStack {
                ForEach(1...5, id: \.self) { n in
                    let segDeg = 270.0 / 5.0
                    let gapDeg = 3.0
                    let startDeg = 135.0 + Double(n - 1) * segDeg + gapDeg / 2.0
                    let endDeg = 135.0 + Double(n) * segDeg - gapDeg / 2.0
                    let lit = n <= active
                    let opacity = 0.45 + (0.55 * Double(n - 1)) / 4.0

                    ArcSegmentShape(startAngle: .degrees(startDeg), endAngle: .degrees(endDeg))
                        .stroke(
                            lit ? palette.accentColor.opacity(opacity) : palette.text.opacity(0.14),
                            style: StrokeStyle(lineWidth: strokeWidth, lineCap: .butt)
                        )
                }

                VStack(spacing: 3.6) {
                    Text(active > 0 ? "\(active)" : "–")
                        .font(.system(size: 48.6, weight: .heavy).monospacedDigit())
                        .foregroundStyle(active > 0 ? palette.accentText : palette.text3)
                    Text(meta?.label ?? "Tap ring")
                        .font(.system(size: 15.3, weight: .bold))
                        .foregroundStyle(palette.text)
                    Text(meta?.sub ?? "How many reps left?")
                        .font(.system(size: 11.7))
                        .foregroundStyle(palette.text2)
                }
            }
            .frame(width: size, height: size)
            .contentShape(Circle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { val in
                        let cx = size / 2
                        let cy = size / 2
                        var deg = atan2(val.location.y - cy, val.location.x - cx) * 180.0 / .pi
                        if deg < 0 { deg += 360 }
                        // Map 135°...405° (mod 360) -> 0...270
                        let rel = deg >= 135 ? deg - 135 : deg + 225
                        guard rel <= 300 else { return }
                        let clamped = min(269.9, max(0, rel))
                        let level = min(5, max(1, Int(clamped / 54.0) + 1))
                        if value != level {
                            Haptics.tick()
                            onSelect(level)
                        }
                    }
            )

            HStack {
                Text("Easy")
                Spacer()
                Text("Failure")
            }
            .font(.system(size: 10.8, weight: .semibold))
            .foregroundStyle(palette.text2)
            .frame(width: 176.4)
        }
    }
}

public struct EffortBadgeView: View {
    public let value: Int?
    public let palette: AppPalette

    public var body: some View {
        let active = value ?? 0
        ZStack {
            ForEach(1...5, id: \.self) { n in
                let segDeg = 270.0 / 5.0
                let gapDeg = 14.0
                let startDeg = 135.0 + Double(n - 1) * segDeg + gapDeg / 2.0
                let endDeg = 135.0 + Double(n) * segDeg - gapDeg / 2.0
                let lit = n <= active
                let opacity = 0.45 + (0.55 * Double(n - 1)) / 4.0

                ArcSegmentShape(startAngle: .degrees(startDeg), endAngle: .degrees(endDeg), inset: 2.5)
                    .stroke(
                        lit ? palette.accentColor.opacity(opacity) : palette.text.opacity(0.16),
                        style: StrokeStyle(lineWidth: 3, lineCap: .round)
                    )
            }
            Text(active > 0 ? "\(active)" : "–")
                .font(.system(size: 11.7, weight: .bold).monospacedDigit())
                .foregroundStyle(active > 0 ? palette.text : palette.text3)
        }
        .frame(width: 30.6, height: 30.6)
    }
}

public struct ArcSegmentShape: Shape {
    public var startAngle: Angle
    public var endAngle: Angle
    /// Distance from the frame edge to the arc centre line (12 suits the large dial).
    public var inset: CGFloat = 12

    public func path(in rect: CGRect) -> Path {
        var p = Path()
        let center = CGPoint(x: rect.midX, y: rect.midY)
        let radius = min(rect.width, rect.height) / 2.0 - inset
        p.addArc(center: center, radius: max(4, radius), startAngle: startAngle, endAngle: endAngle, clockwise: false)
        return p
    }
}
