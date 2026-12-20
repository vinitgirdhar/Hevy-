import SwiftUI

public struct FinishWorkoutSheetView: View {
    @Environment(\.dismiss) private var dismiss
    public let request: FinishWorkoutRequest
    public let palette: AppPalette

    @State private var level: Int? = nil

    private var meta: WorkoutRatingMeta? {
        level.map { WorkoutRatings.meta(for: $0) }
    }

    private var heat: Int {
        meta?.heat ?? 0
    }

    public var body: some View {
        let isBlaze = level == 6
        let dialSize: CGFloat = 232

        ZStack {
            (isBlaze ? Color(hex: "#0d0604") : palette.halfSheetBg)
                .ignoresSafeArea()

            VStack {
                Spacer()
                FireCanvasView(heat: heat)
                    .frame(height: 324)
            }
            .ignoresSafeArea()

            VStack(spacing: 12.6) {
                Text("How was it?")
                    .font(.system(size: 23.4, weight: .heavy))
                    .foregroundStyle(isBlaze ? .white : palette.text)
                    .padding(.top, 9)

                Text("Rate your workout. Drag around the dial.")
                    .font(.system(size: 12.6))
                    .foregroundStyle(isBlaze ? Color.white.opacity(0.68) : palette.text2)

                // Interactive 6-segment 250° dial (145° -> 395°)
                ZStack {
                    ForEach(1...6, id: \.self) { n in
                        let seg = 250.0 / 6.0
                        let gap = 3.5
                        let start = 145.0 + Double(n - 1) * seg + gap / 2.0
                        let end = 145.0 + Double(n) * seg - gap / 2.0
                        let lit = (level ?? 0) >= n
                        let segColor: Color = {
                            if !lit { return (isBlaze ? Color.white : palette.text).opacity(0.14) }
                            if n == 6 { return Color(hex: "#ff5a1f") }
                            if n == 5 { return Color(hex: "#ff9a2a") }
                            if n == 4 { return Color(hex: "#ffc43d") }
                            return palette.accentColor
                        }()

                        ArcSegmentShape(startAngle: .degrees(start), endAngle: .degrees(end))
                            .stroke(segColor, style: StrokeStyle(lineWidth: 22, lineCap: .round))
                    }

                    VStack(spacing: 3.6) {
                        if let m = meta {
                            Text(m.name)
                                .font(.system(size: 25.2, weight: .heavy))
                                .foregroundStyle(isBlaze ? Color(hex: "#ffe08a") : palette.text)
                            Text("\(m.level) / 6")
                                .font(.system(size: 13.5, weight: .bold).monospacedDigit())
                                .foregroundStyle(isBlaze ? Color(hex: "#ff9a2a") : palette.accentText)
                        } else {
                            Text("Tap dial")
                                .font(.system(size: 18, weight: .bold))
                                .foregroundStyle(palette.text2)
                            Text("Optional")
                                .font(.system(size: 11.7))
                                .foregroundStyle(palette.text3)
                        }
                    }
                }
                .frame(width: dialSize, height: dialSize)
                .contentShape(Circle())
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onChanged { val in
                            let c = dialSize / 2
                            var deg = atan2(val.location.y - c, val.location.x - c) * 180.0 / .pi
                            if deg < 0 { deg += 360 }
                            let rel = deg >= 145 ? deg - 145 : deg + 215
                            guard rel <= 285 else { return }
                            let clamped = min(249.9, max(0, rel))
                            let next = min(6, max(1, Int(clamped / (250.0 / 6.0)) + 1))
                            if level != next {
                                level = next
                                if next == 6 { Haptics.medium() } else { Haptics.tick() }
                            }
                        }
                )

                Text(meta?.line ?? "Helps HEVY estimate how much fatigue this workout caused.")
                    .font(.system(size: 12.6, weight: .medium))
                    .foregroundStyle(isBlaze ? Color.white.opacity(0.82) : palette.text2)
                    .multilineTextAlignment(.center)
                    .frame(minHeight: 32.4)

                if request.dropped > 0 {
                    Text("\(UnitFormat.plural(request.dropped, "unchecked set")) \(request.dropped == 1 ? "is" : "are") left out.")
                        .font(.system(size: 11.7, weight: .medium))
                        .foregroundStyle(palette.warn)
                }

                Button {
                    Haptics.success()
                    let picked = level
                    dismiss()
                    request.onFinish(picked)
                } label: {
                    Text(isBlaze ? "Finish like a legend" : "Finish workout")
                        .font(.system(size: 15.3, weight: .bold))
                        .foregroundStyle(isBlaze ? .black : palette.onAccent)
                        .frame(maxWidth: .infinity)
                        .frame(height: 46.8)
                        .background(
                            Capsule().fill(
                                isBlaze
                                    ? AnyShapeStyle(LinearGradient(colors: [Color(hex: "#ff6a1a"), Color(hex: "#ffab2e")], startPoint: .leading, endPoint: .trailing))
                                    : AnyShapeStyle(palette.accentColor)
                            )
                        )
                }
                .buttonStyle(.hevyPress)

                Button {
                    Haptics.tap()
                    dismiss()
                } label: {
                    Text("Keep training")
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(isBlaze ? Color.white.opacity(0.75) : palette.text2)
                        .padding(.vertical, 5.4)
                }
                .buttonStyle(.hevyPress)
            }
            .padding(.horizontal, 19.8)
            .padding(.vertical, 16)
        }
    }
}
