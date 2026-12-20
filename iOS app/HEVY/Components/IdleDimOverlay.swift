import SwiftUI
import UIKit

/// OLED pure-black standby overlay shown after `idleSeconds` of inactivity during an active workout.
public struct IdleDimOverlay: View {
    public let session: Session
    public let exercises: [String: Exercise]
    public let restDurationSec: Int
    public let palette: AppPalette
    public let onWake: () -> Void

    public var body: some View {
        TimelineView(.periodic(from: .now, by: 0.5)) { timeline in
            let nowMs = timeline.date.timeIntervalSince1970 * 1000.0
            let restRemMs = session.restEnd.map { max(0.0, $0 - nowMs) } ?? 0
            let hasRest = restRemMs > 0
            let doneCount = session.exercises.reduce(0) { $0 + $1.sets.filter(\.done).count }
            let totalCount = session.exercises.reduce(0) { $0 + $1.sets.count }

            ZStack {
                Color.black.ignoresSafeArea()

                VStack(spacing: 25.2) {
                    Text(session.name)
                        .font(.system(size: 15.3, weight: .semibold))
                        .foregroundStyle(Color.white.opacity(0.45))

                    if hasRest {
                        let totalRest = max(1.0, Double(restDurationSec) * 1000.0)
                        let frac = min(1.0, restRemMs / totalRest)
                        ZStack {
                            Circle()
                                .stroke(Color.white.opacity(0.1), lineWidth: 5)
                            Circle()
                                .trim(from: 0, to: CGFloat(frac))
                                .stroke(palette.accentColor, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                                .rotationEffect(.degrees(-90))
                                .shadow(color: palette.finish == .vivid ? palette.accentColor.opacity(0.45) : .clear, radius: 10)
                            VStack(spacing: 5.4) {
                                Text("REST")
                                    .font(.system(size: 10.8, weight: .bold))
                                    .tracking(2)
                                    .foregroundStyle(palette.accentColor)
                                Text(UnitFormat.fmtClock(restRemMs))
                                    .font(.system(size: 55.8, weight: .ultraLight).monospacedDigit())
                                    .foregroundStyle(.white)
                                    .contentTransition(.numericText())
                            }
                        }
                        .frame(width: 216, height: 216)
                    } else {
                        Text(UnitFormat.fmtClock(nowMs - session.startedAt))
                            .font(.system(size: 73.8, weight: .ultraLight).monospacedDigit())
                            .foregroundStyle(.white)
                            .contentTransition(.numericText())
                    }

                    VStack(spacing: 5.4) {
                        Text("\(doneCount) of \(totalCount) sets done")
                            .font(.system(size: 13.5, weight: .medium))
                            .foregroundStyle(Color.white.opacity(0.5))
                        if let nextLine = nextSetSummary {
                            Text(nextLine)
                                .font(.system(size: 12.6, weight: .regular))
                                .foregroundStyle(Color.white.opacity(0.35))
                        }
                    }

                    Text("Tap anywhere to wake")
                        .font(.system(size: 11.7, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.28))
                        .padding(.top, 21.6)
                }
                .padding(28.8)
            }
            .contentShape(Rectangle())
            .onTapGesture {
                Haptics.tap()
                onWake()
            }
        }
        .transition(.opacity)
    }

    private var nextSetSummary: String? {
        for ex in session.exercises {
            for (i, st) in ex.sets.enumerated() where !st.done {
                let name = exercises[ex.exerciseId]?.name ?? "Exercise"
                return "Next: \(name) · Set \(i + 1)"
            }
        }
        return nil
    }
}
