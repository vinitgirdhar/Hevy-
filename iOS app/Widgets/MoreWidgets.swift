import SwiftUI
import WidgetKit

// MARK: - Weekly goal

struct WeeklyGoalWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "weekly-goal", provider: SnapshotProvider()) { entry in
            WeeklyGoalWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(SharedLinks.today)
        }
        .configurationDisplayName("Weekly Goal")
        .description("Workouts this week against your goal, day by day.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    }
}

private struct WeeklyGoalWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SnapshotEntry

    var body: some View {
        let s = entry.snapshot
        let goal = max(1, s.weekGoal)
        let pct = min(1, Double(s.weekDone) / Double(goal))
        if family == .accessoryCircular {
            Gauge(value: pct) {
                Image(systemName: "target")
            } currentValueLabel: {
                Text("\(s.weekDone)/\(goal)")
                    .font(.caption.weight(.bold).monospacedDigit())
            }
            .gaugeStyle(.accessoryCircularCapacity)
        } else if !entry.hasData {
            NoDataView()
        } else {
            HStack(spacing: 14) {
                GoalRing(done: s.weekDone, goal: goal, accent: entry.accent)
                    .frame(width: family == .systemMedium ? 84 : nil)
                if family == .systemMedium {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(s.weekDone >= goal ? "Goal reached" : "\(goal - s.weekDone) to go")
                            .font(.headline)
                        Text("\(s.streak)-week streak")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                        WeekDots(days: s.weekDays, labels: s.weekLabels, accent: entry.accent)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

private struct GoalRing: View {
    let done: Int
    let goal: Int
    let accent: Color

    var body: some View {
        ZStack {
            Circle().stroke(.quaternary, lineWidth: 10)
            Circle()
                .trim(from: 0, to: min(1, Double(done) / Double(max(1, goal))))
                .stroke(accent, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text("\(done)")
                    .font(.system(.title, design: .rounded).weight(.bold).monospacedDigit())
                Text("of \(goal)")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
        }
        .padding(5)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(done) of \(goal) workouts this week")
    }
}

private struct WeekDots: View {
    let days: [Bool]
    let labels: [String]
    let accent: Color

    var body: some View {
        HStack(spacing: 6) {
            ForEach(Array(days.prefix(7).enumerated()), id: \.offset) { i, trained in
                VStack(spacing: 3) {
                    Circle()
                        .fill(trained ? AnyShapeStyle(accent) : AnyShapeStyle(.quaternary))
                        .frame(width: 12, height: 12)
                    Text(i < labels.count ? labels[i] : "")
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(.secondary)
                }
            }
        }
    }
}

// MARK: - Start a routine

struct RoutinesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "routines", provider: SnapshotProvider()) { entry in
            RoutinesWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("Start a Routine")
        .description("Tap one of your workouts to start it.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

private struct RoutinesWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SnapshotEntry

    var body: some View {
        let s = entry.snapshot
        if !entry.hasData {
            NoDataView()
        } else if let active = s.activeName {
            Link(destination: SharedLinks.openWorkout) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("Workout running", systemImage: "dumbbell.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(entry.accent)
                    Text(active)
                        .font(.title3.weight(.bold))
                        .lineLimit(1)
                    if let started = s.activeStartedAt {
                        Text(started, style: .timer)
                            .font(.title2.weight(.semibold).monospacedDigit())
                    }
                    Spacer(minLength: 0)
                    Text("Tap to resume")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
        } else if s.routines.isEmpty {
            Link(destination: SharedLinks.quickStart) {
                VStack(spacing: 6) {
                    Image(systemName: "plus.circle.fill")
                        .font(.title)
                        .foregroundStyle(entry.accent)
                    Text("No workouts yet")
                        .font(.headline)
                    Text("Tap to start an empty one")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        } else {
            let shown = Array(s.routines.prefix(4))
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Start a workout")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Spacer()
                    if let ready = s.readyLabel {
                        Text("Ready: \(ready)")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(entry.accent)
                            .lineLimit(1)
                    }
                }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                    ForEach(shown, id: \.self) { r in
                        Link(destination: SharedLinks.startRoutine(r.id)) {
                            RoutineTile(routine: r, tall: family == .systemLarge)
                        }
                    }
                }
                if family == .systemLarge {
                    Spacer(minLength: 0)
                    Link(destination: SharedLinks.quickStart) {
                        Label("Empty workout", systemImage: "play.fill")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(Capsule().fill(.quaternary))
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

private struct RoutineTile: View {
    let routine: WidgetSnapshot.RoutineChip
    let tall: Bool

    var body: some View {
        let color = Color(sharedHex: routine.colorHex)
        HStack(spacing: 8) {
            ZStack {
                RoundedRectangle(cornerRadius: 7, style: .continuous).fill(color)
                Image(systemName: "dumbbell.fill")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(Color.sharedInk(onHex: routine.colorHex))
            }
            .frame(width: 26, height: 26)
            VStack(alignment: .leading, spacing: 1) {
                Text(routine.name)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Text("\(routine.exercises) exercises")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 8)
        .padding(.vertical, tall ? 14 : 8)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(.quaternary.opacity(0.6)))
        .accessibilityLabel("Start \(routine.name)")
    }
}

// MARK: - Last workout

struct LastWorkoutWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "last-workout", provider: SnapshotProvider()) { entry in
            LastWorkoutWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(SharedLinks.sessions)
        }
        .configurationDisplayName("Last Workout")
        .description("Your most recent session at a glance.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

private struct LastWorkoutWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SnapshotEntry

    var body: some View {
        let s = entry.snapshot
        if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 2) {
                Label(s.lastWorkout ?? "No workouts yet", systemImage: "clock.arrow.circlepath")
                    .font(.headline)
                    .lineLimit(1)
                if let at = s.lastWorkoutAt {
                    Text(at, style: .relative)
                        .font(.caption)
                }
                Text("\(s.lastSets) sets · \(s.lastVolume ?? "–")")
                    .font(.caption)
            }
        } else if !entry.hasData {
            NoDataView()
        } else if let name = s.lastWorkout {
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Last workout")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Spacer()
                    if s.lastPRs > 0 {
                        Label("\(s.lastPRs)", systemImage: "trophy.fill")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(.yellow)
                    }
                }
                Text(name)
                    .font(.title3.weight(.bold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                if let at = s.lastWorkoutAt {
                    Text(at, format: .relative(presentation: .named))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
                HStack(spacing: 10) {
                    metric("Sets", "\(s.lastSets)")
                    metric("Volume", s.lastVolume ?? "–")
                    if family == .systemMedium {
                        metric("Time", s.lastMinutes.map { "\($0) min" } ?? "–")
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            VStack(spacing: 6) {
                Image(systemName: "clock.arrow.circlepath")
                    .font(.title2)
                    .foregroundStyle(.secondary)
                Text("No workouts yet")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
    }

    private func metric(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.subheadline.weight(.bold).monospacedDigit())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
