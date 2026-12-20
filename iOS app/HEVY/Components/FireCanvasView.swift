import SwiftUI

/// 60fps additive fire/ember/spark particle canvas matching `src/components/FireLayer.tsx`.
public struct FireCanvasView: View {
    public let heat: Int // 0 = off, 1 = embers, 2 = low flames, 3 = full blaze

    public init(heat: Int) {
        self.heat = heat
    }

    public var body: some View {
        if heat <= 0 {
            Color.clear
        } else {
            TimelineView(.animation(minimumInterval: 1.0 / 60.0)) { timeline in
                let t = timeline.date.timeIntervalSinceReferenceDate
                Canvas { ctx, size in
                    ctx.blendMode = .plusLighter
                    let intensity = Double(heat) / 3.0
                    let flameCount = heat == 1 ? 18 : (heat == 2 ? 32 : 52)
                    let sparkCount = heat == 1 ? 6 : (heat == 2 ? 14 : 28)

                    // Rising glowing flames
                    for i in 0..<flameCount {
                        let seed = Double(i) * 1.6180339
                        let speed = (0.45 + Double(heat) * 0.28) * (0.75 + 0.5 * fract(seed * 7.3))
                        let age = fract(t * speed + seed)
                        let life = 1.0 - age
                        let spread = (fract(seed * 13.7) + fract(seed * 29.1) + fract(seed * 41.3)) / 3.0 - 0.5
                        let wobble = sin(t * 4.2 + seed * 10.0) * 18.0 * age
                        let x = size.width * (0.5 + spread * 0.95) + wobble
                        let maxRise = size.height * (0.35 + 0.58 * intensity)
                        let y = size.height + 16 - age * maxRise
                        let baseR = (30.0 + Double(heat) * 18.0) * (0.4 + 0.6 * life)

                        let color: Color = {
                            if age < 0.28 { return Color(red: 1.0, green: 0.96, blue: 0.78).opacity(life * 0.55) }
                            if age < 0.62 { return Color(red: 1.0, green: 0.66, blue: 0.18).opacity(life * 0.55) }
                            return Color(red: 0.90, green: 0.26, blue: 0.06).opacity(life * 0.5)
                        }()

                        let rect = CGRect(x: x - baseR, y: y - baseR, width: baseR * 2, height: baseR * 2)
                        ctx.fill(
                            Path(ellipseIn: rect),
                            with: .radialGradient(
                                Gradient(colors: [color, color.opacity(0)]),
                                center: CGPoint(x: x, y: y),
                                startRadius: 0,
                                endRadius: baseR
                            )
                        )
                    }

                    // Rising glowing sparks
                    for i in 0..<sparkCount {
                        let seed = Double(i + 200) * 2.317
                        let speed = 0.75 + Double(heat) * 0.32
                        let age = fract(t * speed + seed)
                        let life = 1.0 - age
                        let x = size.width * (0.12 + 0.76 * fract(seed * 17.9)) + sin(t * 6.5 + seed) * 24.0 * age
                        let y = size.height - age * size.height * 0.92
                        let r: CGFloat = CGFloat(2.2 + 2.4 * life)
                        let sparkColor = Color(red: 1.0, green: 0.94, blue: 0.72).opacity(life * 0.9)
                        ctx.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(sparkColor))
                    }
                }
            }
            .allowsHitTesting(false)
        }
    }

    private func fract(_ x: Double) -> Double {
        x - floor(x)
    }
}
