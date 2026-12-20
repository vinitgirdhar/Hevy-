import ActivityKit
import SwiftUI
import WidgetKit

/// Lock Screen banner + Dynamic Island for the running workout: clock, current exercise and set,
/// and the rest countdown while resting.
struct WorkoutLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
            LockScreenWorkoutView(context: context)
                .activityBackgroundTint(Color.black.opacity(0.72))
                .activitySystemActionForegroundColor(.white)
                .widgetURL(SharedLinks.openWorkout)
        } dynamicIsland: { context in
            let accent = Color(sharedHex: context.attributes.accentHex)
            let resting = isResting(context)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Label(context.attributes.workoutName, systemImage: "dumbbell.fill")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(accent)
                            .lineLimit(1)
                        Text(context.state.startedAt, style: .timer)
                            .font(.title3.weight(.semibold).monospacedDigit())
                            .foregroundStyle(.white)
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(resting ? "Rest" : "Sets")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                        if resting, let start = context.state.restStart, let end = context.state.restEnd {
                            Text(timerInterval: start...end, countsDown: true)
                                .font(.title3.weight(.semibold).monospacedDigit())
                                .foregroundStyle(accent)
                                .multilineTextAlignment(.trailing)
                                .frame(maxWidth: 80, alignment: .trailing)
                        } else {
                            Text("\(context.state.doneSets)/\(context.state.totalSets)")
                                .font(.title3.weight(.semibold).monospacedDigit())
                                .foregroundStyle(.white)
                        }
                    }
                    .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(context.state.exercise)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                            Spacer()
                            Text(context.state.detail)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        SetsProgressBar(context: context, accent: accent)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Image(systemName: resting ? "timer" : "dumbbell.fill")
                    .foregroundStyle(accent)
            } compactTrailing: {
                if resting, let start = context.state.restStart, let end = context.state.restEnd {
                    Text(timerInterval: start...end, countsDown: true)
                        .monospacedDigit()
                        .foregroundStyle(accent)
                        .frame(maxWidth: 44)
                } else {
                    Text(context.state.startedAt, style: .timer)
                        .monospacedDigit()
                        .frame(maxWidth: 52)
                }
            } minimal: {
                if resting, let start = context.state.restStart, let end = context.state.restEnd {
                    ProgressView(timerInterval: start...end, countsDown: true) {
                        EmptyView()
                    } currentValueLabel: {
                        Image(systemName: "timer")
                    }
                    .progressViewStyle(.circular)
                    .tint(accent)
                } else {
                    Image(systemName: "dumbbell.fill")
                        .foregroundStyle(accent)
                }
            }
            .widgetURL(SharedLinks.openWorkout)
            .keylineTint(accent)
        }
    }
}

/// Resting only while the countdown has time left (the content goes stale when it runs out).
private func isResting(_ context: ActivityViewContext<WorkoutActivityAttributes>) -> Bool {
    guard !context.isStale, context.state.restStart != nil, let end = context.state.restEnd else { return false }
    return end > Date()
}

private struct SetsProgressBar: View {
    let context: ActivityViewContext<WorkoutActivityAttributes>
    let accent: Color

    var body: some View {
        let total = max(1, context.state.totalSets)
        ProgressView(value: Double(min(context.state.doneSets, total)), total: Double(total))
            .progressViewStyle(.linear)
            .tint(accent)
    }
}

private struct LockScreenWorkoutView: View {
    let context: ActivityViewContext<WorkoutActivityAttributes>

    var body: some View {
        let accent = Color(sharedHex: context.attributes.accentHex)
        let resting = isResting(context)
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(context.attributes.workoutName)
                        .font(.headline)
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Text(context.state.exercise)
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.white.opacity(0.85))
                        .lineLimit(1)
                    Text(context.state.detail)
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.6))
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 3) {
                    Text(resting ? "Rest" : "Workout")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.white.opacity(0.6))
                    if resting, let start = context.state.restStart, let end = context.state.restEnd {
                        Text(timerInterval: start...end, countsDown: true)
                            .font(.title.weight(.bold).monospacedDigit())
                            .foregroundStyle(accent)
                            .multilineTextAlignment(.trailing)
                            .frame(maxWidth: 110, alignment: .trailing)
                    } else {
                        Text(context.state.startedAt, style: .timer)
                            .font(.title.weight(.bold).monospacedDigit())
                            .foregroundStyle(.white)
                            .multilineTextAlignment(.trailing)
                            .frame(maxWidth: 110, alignment: .trailing)
                    }
                }
            }
            HStack(spacing: 8) {
                SetsProgressBar(context: context, accent: accent)
                Text("\(context.state.doneSets)/\(context.state.totalSets) sets")
                    .font(.caption.weight(.semibold).monospacedDigit())
                    .foregroundStyle(.white.opacity(0.7))
            }
        }
        .padding(16)
    }
}
