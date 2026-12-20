import SwiftUI
import WidgetKit

// MARK: - Timeline

struct SnapshotEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
    /// False before the app has written anything (or without the shared container): show a hint.
    let hasData: Bool

    /// "Today" numbers only count on the day they were written.
    var isSameDay: Bool { Calendar.current.isDate(snapshot.day, inSameDayAs: date) }
    var accent: Color { Color(sharedHex: snapshot.accentHex) }
}

struct SnapshotProvider: TimelineProvider {
    func placeholder(in context: Context) -> SnapshotEntry {
        SnapshotEntry(date: Date(), snapshot: .placeholder, hasData: true)
    }

    func getSnapshot(in context: Context, completion: @escaping (SnapshotEntry) -> Void) {
        completion(entry(at: Date(), preview: context.isPreview))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SnapshotEntry>) -> Void) {
        let now = Date()
        var entries = [entry(at: now, preview: false)]
        // a fresh entry at midnight so "today" resets without the app running
        if let midnight = Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: now)) {
            entries.append(entry(at: midnight, preview: false))
        }
        completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(3 * 3600))))
    }

    private func entry(at date: Date, preview: Bool) -> SnapshotEntry {
        if let saved = SharedStore.load() {
            return SnapshotEntry(date: date, snapshot: saved, hasData: true)
        }
        return SnapshotEntry(date: date, snapshot: .placeholder, hasData: preview)
    }
}

private struct NoDataView: View {
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "dumbbell.fill")
                .font(.title2)
                .foregroundStyle(.secondary)
            Text(SharedStore.containerURL == nil ? "Widget sharing is off in this install" : "Open the app to sync")
                .font(.caption)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
    }
}

// MARK: - Streak

struct StreakWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "streak", provider: SnapshotProvider()) { entry in
            StreakWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(SharedLinks.today)
        }
        .configurationDisplayName("Streak")
        .description("Weekly streak and this week's workouts.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

private struct StreakWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SnapshotEntry

    var body: some View {
        let s = entry.snapshot
        let weekPct = Double(min(s.weekDone, max(1, s.weekGoal))) / Double(max(1, s.weekGoal))
        if !entry.hasData && family == .systemSmall {
            NoDataView()
        } else {
            switch family {
            case .accessoryInline:
                Label("\(s.streak)-week streak · \(s.weekDone)/\(s.weekGoal)", systemImage: "flame.fill")
            case .accessoryCircular:
                Gauge(value: weekPct) {
                    Image(systemName: "flame.fill")
                } currentValueLabel: {
                    Text("\(s.streak)")
                        .font(.title3.weight(.bold))
                }
                .gaugeStyle(.accessoryCircular)
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 2) {
                    Label("\(s.streak)-week streak", systemImage: "flame.fill")
                        .font(.headline)
                    Text("\(s.weekDone) of \(s.weekGoal) this week")
                        .font(.caption)
                    ProgressView(value: weekPct)
                }
            default:
                VStack(alignment: .leading, spacing: 4) {
                    Image(systemName: "flame.fill")
                        .font(.title2)
                        .foregroundStyle(s.streak > 0 ? entry.accent : .secondary)
                    Spacer(minLength: 0)
                    Text("\(s.streak)")
                        .font(.system(size: 44, weight: .bold, design: .rounded))
                        .minimumScaleFactor(0.6)
                    Text(s.streak == 1 ? "week streak" : "weeks streak")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    ProgressView(value: weekPct)
                        .tint(entry.accent)
                    Text("\(s.weekDone)/\(s.weekGoal) this week")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
        }
    }
}

// MARK: - Today

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "today", provider: SnapshotProvider()) { entry in
            TodayWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(entry.snapshot.activeName != nil ? SharedLinks.openWorkout : SharedLinks.today)
        }
        .configurationDisplayName("Today")
        .description("Sets, volume and time trained today.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

private struct TodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SnapshotEntry

    var body: some View {
        let s = entry.snapshot
        let sets = entry.isSameDay ? s.todaySets : 0
        let volume = entry.isSameDay ? s.todayVolume : "0"
        let minutes = entry.isSameDay ? s.todayMinutes : 0
        if !entry.hasData && family != .accessoryRectangular {
            NoDataView()
        } else if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 2) {
                if let active = s.activeName, let started = s.activeStartedAt {
                    Label(active, systemImage: "dumbbell.fill")
                        .font(.headline)
                    Text(started, style: .timer)
                        .font(.caption.monospacedDigit())
                } else {
                    Label("Today", systemImage: "dumbbell.fill")
                        .font(.headline)
                    Text("\(sets) sets · \(minutes) min")
                        .font(.caption)
                    Text(volume)
                        .font(.caption)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(s.activeName ?? "Today")
                        .font(.headline)
                        .lineLimit(1)
                    Spacer()
                    if let started = s.activeStartedAt, s.activeName != nil {
                        Text(started, style: .timer)
                            .font(.caption.weight(.semibold).monospacedDigit())
                            .foregroundStyle(entry.accent)
                            .multilineTextAlignment(.trailing)
                            .frame(maxWidth: 60, alignment: .trailing)
                    }
                }
                if family == .systemMedium {
                    HStack(spacing: 12) {
                        stat("Sets", "\(sets)")
                        stat("Volume", volume)
                        stat("Time", "\(minutes) min")
                    }
                    Spacer(minLength: 0)
                    if let last = s.lastWorkout, let at = s.lastWorkoutAt {
                        Text("Last: \(last) · \(at, style: .relative) ago")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                } else {
                    stat("Sets", "\(sets)")
                    stat("Volume", volume)
                    Spacer(minLength: 0)
                    Text("\(minutes) min trained")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private func stat(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.title3.weight(.bold).monospacedDigit())
                .minimumScaleFactor(0.6)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Recovery

struct RecoveryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "recovery", provider: SnapshotProvider()) { entry in
            RecoveryWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(SharedLinks.body)
        }
        .configurationDisplayName("Recovery")
        .description("What you're ready to train and which muscles still need rest.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

private struct RecoveryWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SnapshotEntry

    var body: some View {
        let s = entry.snapshot
        if !entry.hasData && family != .accessoryRectangular {
            NoDataView()
        } else if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 2) {
                Label("Ready: \(s.readyLabel ?? "Anything")", systemImage: "figure.strengthtraining.traditional")
                    .font(.headline)
                    .lineLimit(1)
                if let m = s.muscles.first {
                    Text("\(m.name) \(m.pct)% recovered")
                        .font(.caption)
                } else {
                    Text("All muscles recovered")
                        .font(.caption)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 6) {
                Text("Ready for")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                HStack(alignment: .firstTextBaseline) {
                    Text(s.readyLabel ?? "Anything")
                        .font(.title3.weight(.bold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    if let score = s.readyScore {
                        Text("\(score)%")
                            .font(.subheadline.weight(.semibold).monospacedDigit())
                            .foregroundStyle(entry.accent)
                    }
                }
                Spacer(minLength: 0)
                if s.muscles.isEmpty {
                    Text("All muscles recovered")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(s.muscles.prefix(family == .systemMedium ? 4 : 2), id: \.self) { m in
                        HStack(spacing: 6) {
                            Text(m.name)
                                .font(.caption)
                                .lineLimit(1)
                            Spacer(minLength: 4)
                            ProgressView(value: Double(m.pct), total: 100)
                                .tint(m.pct < 50 ? Color.red : (m.pct < 80 ? Color.orange : Color.green))
                                .frame(width: family == .systemMedium ? 120 : 44)
                            Text("\(m.pct)%")
                                .font(.caption2.monospacedDigit())
                                .foregroundStyle(.secondary)
                                .frame(width: 30, alignment: .trailing)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

// MARK: - Quick start

struct QuickStartWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "quick-start", provider: SnapshotProvider()) { entry in
            QuickStartWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(SharedLinks.quickStart)
        }
        .configurationDisplayName("Quick Start")
        .description("Start an empty workout, or jump back into the one running.")
        .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

private struct QuickStartWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SnapshotEntry

    var body: some View {
        let running = entry.snapshot.activeName != nil
        if family == .accessoryCircular {
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: running ? "dumbbell.fill" : "play.fill")
                    .font(.title2.weight(.bold))
            }
        } else {
            VStack(alignment: .leading, spacing: 6) {
                ZStack {
                    Circle().fill(entry.accent)
                    Image(systemName: running ? "dumbbell.fill" : "play.fill")
                        .font(.title2.weight(.bold))
                        .foregroundStyle(.black)
                }
                .frame(width: 48, height: 48)
                Spacer(minLength: 0)
                Text(running ? "Resume" : "Quick Start")
                    .font(.headline)
                Text(running ? (entry.snapshot.activeName ?? "Workout") : "Empty workout")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}
