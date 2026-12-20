import SwiftUI

/// Interactive 16-icon orbital rotary ring picker matching `src/components/IconRing.tsx`.
public struct IconRingView: View {
    @Binding public var selected: RoutineIconName
    public let color: RoutineColor
    public let palette: AppPalette
    public var onPick: ((RoutineIconName) -> Void)? = nil

    @State private var rotationDeg: Double = 0
    @State private var dragStartAngle: Double? = nil
    @State private var dragBaseRotation: Double = 0
    @State private var lastIndex: Int = 0

    private let icons = RoutineIconName.allCases
    private let ringSize: CGFloat = 286
    private let orbitR: CGFloat = 116
    private var stepDeg: Double { 360.0 / Double(icons.count) }

    public var body: some View {
        ZStack {
            // Track ring
            Circle()
                .strokeBorder(palette.sep, lineWidth: 1)
                .frame(width: orbitR * 2, height: orbitR * 2)

            // 12 o'clock marker
            Capsule()
                .fill(color.color)
                .frame(width: 4.5, height: 12.6)
                .offset(y: -(orbitR + 24))

            // 16 orbital icon cells
            ForEach(Array(icons.enumerated()), id: \.element.id) { idx, icon in
                let angleDeg = Double(idx) * stepDeg + rotationDeg - 90.0
                let rad = angleDeg * .pi / 180.0
                let x = cos(rad) * orbitR
                let y = sin(rad) * orbitR
                let distFromTop = abs(normalizedDelta(angleDeg + 90.0))
                let near = max(0.0, 1.0 - distFromTop / 45.0)
                let isSelected = icon == selected
                let scale = 0.9 + 0.3 * near
                let op = 0.45 + 0.55 * max(0.0, 1.0 - distFromTop / 150.0)

                Button {
                    selectIndex(idx, animated: true)
                } label: {
                    ZStack {
                        Circle()
                            .fill(isSelected ? color.color : palette.surface2)
                            .shadow(color: isSelected && palette.finish == .vivid ? color.color.opacity(0.45) : .clear, radius: 10)
                        Image(systemName: icon.sfSymbol)
                            .font(.system(size: 14.4, weight: .semibold))
                            .foregroundStyle(isSelected ? ThemeEngine.inkOn(color.hex) : palette.text2)
                    }
                    .frame(width: 36, height: 36)
                    .scaleEffect(scale)
                    .opacity(op)
                }
                .buttonStyle(.hevyPress)
                .offset(x: x, y: y)
            }

            // Center preview circle
            VStack(spacing: 3.6) {
                Image(systemName: selected.sfSymbol)
                    .font(.system(size: 32.4, weight: .bold))
                    .foregroundStyle(color.color)
                Text(selected.label)
                    .font(.system(size: 10.8, weight: .semibold))
                    .foregroundStyle(palette.text2)
            }
            .frame(width: 100.8, height: 100.8)
            .background(
                Circle()
                    .fill(color.color.opacity(0.12))
                    .overlay(Circle().strokeBorder(color.color.opacity(0.28), lineWidth: 1))
            )
        }
        .frame(width: ringSize, height: ringSize)
        .contentShape(Circle())
        .gesture(
            DragGesture(minimumDistance: 6)
                .onChanged { val in
                    let center = CGPoint(x: ringSize / 2, y: ringSize / 2)
                    let curAngle = atan2(val.location.y - center.y, val.location.x - center.x) * 180.0 / .pi
                    if dragStartAngle == nil {
                        dragStartAngle = curAngle
                        dragBaseRotation = rotationDeg
                    }
                    let delta = normalizedDelta(curAngle - (dragStartAngle ?? curAngle))
                    rotationDeg = dragBaseRotation + delta
                    let idx = indexForRotation(rotationDeg)
                    if idx != lastIndex {
                        lastIndex = idx
                        selected = icons[idx]
                        Haptics.tick()
                    }
                }
                .onEnded { _ in
                    dragStartAngle = nil
                    let idx = indexForRotation(rotationDeg)
                    selectIndex(idx, animated: true)
                }
        )
        .onAppear {
            if let idx = icons.firstIndex(of: selected) {
                lastIndex = idx
                rotationDeg = -Double(idx) * stepDeg
            }
        }
    }

    private func selectIndex(_ idx: Int, animated: Bool) {
        let targetRaw = -Double(idx) * stepDeg
        let delta = normalizedDelta(targetRaw - rotationDeg)
        let target = rotationDeg + delta
        lastIndex = idx
        selected = icons[idx]
        Haptics.tick()
        if animated {
            withAnimation(.spring(duration: 0.42, bounce: 0.18)) {
                rotationDeg = target
            }
        } else {
            rotationDeg = target
        }
        onPick?(icons[idx])
    }

    private func indexForRotation(_ rot: Double) -> Int {
        let raw = (-rot / stepDeg).rounded()
        let mod = Int(raw) % icons.count
        return (mod + icons.count) % icons.count
    }

    private func normalizedDelta(_ deg: Double) -> Double {
        var d = deg.truncatingRemainder(dividingBy: 360.0)
        if d > 180 { d -= 360 }
        if d < -180 { d += 360 }
        return d
    }
}
