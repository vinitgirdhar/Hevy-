import SwiftUI

public struct TodayTabView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let palette: AppPalette

    @State private var selectedDay: Double = StatsEngine.startOfDay(UnitFormat.nowMs())

    private var today: Double { StatsEngine.startOfDay(UnitFormat.nowMs()) }
    private var isToday: Bool { selectedDay >= today }

    private var pageTitle: String {
        if selectedDay == today { return "Today" }
        if selectedDay == StatsEngine.addDays(today, -1) { return "Yesterday" }
        let fmt = DateFormatter()
        fmt.dateFormat = "EEEE"
        return fmt.string(from: Date(timeIntervalSince1970: selectedDay / 1000.0))
    }

    private var trainedDays: Set<Double> {
        Set(store.sessions.map { StatsEngine.startOfDay($0.startedAt) })
    }

    public var body: some View {
        let now = UnitFormat.nowMs()
        let unit = store.weightUnit
        let streak = StatsEngine.weeklyStreak(store.sessions, goal: store.profile.weeklyGoal, now: now)
        let daySessions = StatsEngine.sessionsOnDay(store.sessions, day: selectedDay)
        let daySum = StatsEngine.summarize(daySessions)

        let weekSeries = StatsEngine.series(store.sessions, metric: .volume, buckets: 8, unit: .week, now: now)
        let thisWeekVol = Int((weekSeries.last?.value ?? 0).rounded())

        let cal = RecoveryEngine.calibration(store.sessions)
        let statuses = RecoveryEngine.analyzeMuscles(
            sessions: store.allSessionsWithActive,
            exercises: store.exerciseMap,
            at: now,
            profile: RecoveryProfile.from(store.profile)
        )
        let ready = RecoveryEngine.suggestNext(
            statuses: statuses,
            routines: store.routines,
            exercises: store.exerciseMap,
            calibrated: cal.calibrated
        )
        let lifts = ProgressEngine.topLifts(sessions: store.sessions, now: now, limit: 4)

        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    // Top header (matching screenshot 03-today.png)
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(UnitFormat.fmtDate(selectedDay, style: .fullDayTitle).uppercased())
                                .font(.system(size: 12, weight: .semibold))
                                .tracking(0.8)
                                .foregroundStyle(palette.text2)
                            Text(pageTitle)
                                .font(.system(size: 34, weight: .bold))
                                .foregroundStyle(palette.text)
                        }
                        Spacer()
                        GlassEffectContainer(spacing: 2) {
                            HStack(spacing: 4) {
                                Button {
                                    Haptics.tap()
                                    router.present(.calendar(CalendarRequest { picked in
                                        selectedDay = picked
                                    }))
                                } label: {
                                    Image(systemName: "calendar")
                                        .font(.system(size: 16, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                        .frame(width: 40, height: 40)
                                }
                                .buttonStyle(.plain)

                                Button {
                                    Haptics.tap()
                                    router.present(.share(.day(day: selectedDay, title: pageTitle)))
                                } label: {
                                    Image(systemName: "square.and.arrow.up")
                                        .font(.system(size: 16, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                        .frame(width: 40, height: 40)
                                }
                                .buttonStyle(.plain)
                            }
                            .padding(.horizontal, 6)
                            .glassEffect(.regular.interactive(), in: .capsule)
                        }
                    }
                    .padding(.top, 6)

                    // Horizontal Week Strip (past 12 weeks swipeable, snapping to current week)
                    WeekStripView(
                        selectedDay: $selectedDay,
                        today: today,
                        trainedDays: trainedDays,
                        palette: palette
                    )

                    // Weekly Goal Streak Card
                    Button {
                        Haptics.tap()
                        router.present(.streak)
                    } label: {
                        weeklyGoalCard(streak: streak, now: now)
                    }
                    .buttonStyle(.plain)

                    // Selected-Day Summary Card
                    if !daySessions.isEmpty {
                        VStack(alignment: .leading, spacing: 14) {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(daySessions) { s in
                                        Button {
                                            Haptics.tap()
                                            router.push(.session(id: s.id))
                                        } label: {
                                            HStack(spacing: 6) {
                                                Circle()
                                                    .fill(palette.accentColor)
                                                    .frame(width: 7, height: 7)
                                                Text(s.name)
                                                    .font(.system(size: 14, weight: .semibold))
                                                    .foregroundStyle(palette.text)
                                                Image(systemName: "chevron.right")
                                                    .font(.system(size: 11, weight: .bold))
                                                    .foregroundStyle(palette.text3)
                                            }
                                            .padding(.horizontal, 12)
                                            .padding(.vertical, 6)
                                            .background(Capsule().fill(palette.surface2))
                                        }
                                        .buttonStyle(.plain)
                                    }
                                }
                            }

                            HStack(spacing: 12) {
                                bigStatButton(metric: .sets, title: "Sets", value: "\(daySum.sets)")
                                bigStatButton(metric: .reps, title: "Reps", value: "\(daySum.reps)")
                                bigStatButton(metric: .volume, title: "Volume", value: UnitFormat.fmtVolume(Double(daySum.volume), unit: unit))
                            }
                        }
                        .hevyCard(palette)

                        // Detail Rows Group
                        VStack(spacing: 0) {
                            metricRow(icon: "dumbbell.fill", color: TileColor.blue, title: "Exercises", value: "\(daySum.exercises)", metric: .exercises)
                            Divider().overlay(palette.sep)
                            metricRow(icon: "clock.fill", color: TileColor.green, title: "Duration", value: daySum.durationMs > 0 ? UnitFormat.fmtDuration(daySum.durationMs) : "—", metric: .duration)
                            Divider().overlay(palette.sep)
                            metricRow(icon: "timer", color: TileColor.orange, title: "Avg rest", value: UnitFormat.fmtRest(daySum.avgRestMs), metric: .rest)
                            if let firstStart = daySessions.map(\.startedAt).min() {
                                Divider().overlay(palette.sep)
                                HStack(spacing: 12) {
                                    SettingsTileIcon(systemName: "sunrise.fill", color: TileColor.indigo, size: 30)
                                    Text("Started")
                                        .font(.system(size: 16, weight: .medium))
                                        .foregroundStyle(palette.text)
                                    Spacer()
                                    Text(UnitFormat.fmtTime(firstStart))
                                        .font(.system(size: 15, weight: .medium).monospacedDigit())
                                        .foregroundStyle(palette.text2)
                                }
                                .padding(.horizontal, 14)
                                .padding(.vertical, 12)
                            }
                        }
                        .hevyGroup(palette)
                    } else {
                        // Empty / Rest Day Card (matching screenshot 03-today.png)
                        VStack(spacing: 12) {
                            Image(systemName: isToday ? "dumbbell.fill" : "bed.double.fill")
                                .font(.system(size: 32, weight: .medium))
                                .foregroundStyle(palette.text3)
                            Text(isToday ? "No workout yet" : "Rest day")
                                .font(.system(size: 20, weight: .bold))
                                .foregroundStyle(palette.text)
                            Text(isToday ? "Pick a workout from Sets to get going." : "Nothing logged this day.")
                                .font(.system(size: 14))
                                .foregroundStyle(palette.text2)
                            if isToday {
                                AccentPillButton(title: "Choose workout", palette: palette) {
                                    router.tab = .sets
                                }
                                .padding(.top, 4)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .hevyCard(palette)
                    }

                    // Overview 2-col Grid
                    Text("Overview")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(palette.text2)
                        .padding(.horizontal, 4)

                    HStack(spacing: 12) {
                        Button {
                            Haptics.tap()
                            router.push(.metric(.volume))
                        } label: {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Volume this week")
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(palette.text2)
                                Text(UnitFormat.fmtVolume(Double(thisWeekVol), unit: unit))
                                    .font(.system(size: 22, weight: .bold).monospacedDigit())
                                    .foregroundStyle(palette.text)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.7)
                                Spacer(minLength: 4)
                                SparklineView(
                                    points: weekSeries.map(\.value),
                                    accent: palette.accentColor,
                                    surface: palette.surfaceSolid,
                                    height: 54
                                )
                            }
                            .frame(maxWidth: .infinity, minHeight: 152, alignment: .topLeading)
                            .hevyCard(palette)
                        }
                        .buttonStyle(.plain)

                        Button {
                            Haptics.tap()
                            if let rid = ready?.routineId {
                                router.push(.routine(id: rid))
                            } else {
                                router.tab = .body
                            }
                        } label: {
                            VStack(alignment: .leading, spacing: 10) {
                                SettingsTileIcon(systemName: ready != nil ? "safari.fill" : "sparkles", color: ready != nil ? TileColor.green : TileColor.indigo, size: 36)
                                Spacer(minLength: 4)
                                if let ready {
                                    Text("Ready for")
                                        .font(.system(size: 13))
                                        .foregroundStyle(palette.text2)
                                    Text(ready.label)
                                        .font(.system(size: 19, weight: .bold))
                                        .foregroundStyle(palette.text)
                                        .lineLimit(2)
                                    Text("\(ready.score)% recovered")
                                        .font(.system(size: 13, weight: .semibold))
                                        .foregroundStyle(palette.good)
                                } else {
                                    Text("Calibrating")
                                        .font(.system(size: 13))
                                        .foregroundStyle(palette.text2)
                                    Text("\(cal.done)/\(cal.needed) workouts")
                                        .font(.system(size: 19, weight: .bold))
                                        .foregroundStyle(palette.text)
                                    Text("Keep logging")
                                        .font(.system(size: 13, weight: .medium))
                                        .foregroundStyle(palette.text2)
                                }
                            }
                            .frame(maxWidth: .infinity, minHeight: 152, alignment: .topLeading)
                            .hevyCard(palette)
                        }
                        .buttonStyle(.plain)
                    }

                    // Your lifts section
                    if !lifts.isEmpty {
                        Text("Your lifts")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 4)

                        VStack(spacing: 0) {
                            ForEach(Array(lifts.enumerated()), id: \.element.id) { idx, lift in
                                let exName = store.exerciseMap[lift.exerciseId]?.name ?? lift.exerciseId
                                let valStr = lift.metric == .e1rm
                                    ? UnitFormat.fmtWeight(lift.latest, unit: unit)
                                    : "\(Int(lift.latest.rounded())) reps"
                                let pct = Int((lift.change * 100.0).rounded())

                                Button {
                                    Haptics.tap()
                                    router.push(.exercise(id: lift.exerciseId, pane: .chart))
                                } label: {
                                    HStack(spacing: 12) {
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(exName)
                                                .font(.system(size: 16, weight: .semibold))
                                                .foregroundStyle(palette.text)
                                                .lineLimit(1)
                                            HStack(spacing: 6) {
                                                Text(valStr)
                                                    .font(.system(size: 14, weight: .bold).monospacedDigit())
                                                    .foregroundStyle(palette.text2)
                                                if pct != 0 {
                                                    Text(pct > 0 ? "+\(pct)%" : "\(pct)%")
                                                        .font(.system(size: 12, weight: .bold).monospacedDigit())
                                                        .foregroundStyle(pct > 0 ? palette.good : palette.text2)
                                                }
                                            }
                                        }
                                        Spacer()
                                        SparklineView(
                                            points: lift.points.map(\.v),
                                            accent: palette.accentColor,
                                            surface: palette.surfaceSolid,
                                            height: 36,
                                            fit: true
                                        )
                                        .frame(width: 78)
                                        Image(systemName: "chevron.right")
                                            .font(.system(size: 12, weight: .semibold))
                                            .foregroundStyle(palette.text3)
                                    }
                                    .padding(14)
                                }
                                .buttonStyle(.plain)

                                if idx < lifts.count - 1 {
                                    Divider().overlay(palette.sep)
                                }
                            }
                        }
                        .hevyGroup(palette)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 28)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func weeklyGoalCard(streak: StreakInfo, now: Double) -> some View {
        let weekStart = StatsEngine.startOfWeek(now)
        let goal = max(1, streak.goal)
        let remaining = max(0, goal - streak.thisWeek)
        let letters = ["S", "M", "T", "W", "T", "F", "S"]

        return HStack(spacing: 16) {
            // Segmented ring
            ZStack {
                ForEach(0..<goal, id: \.self) { i in
                    let seg = 360.0 / Double(goal)
                    let gap = goal > 1 ? 8.0 : 0.0
                    let start = -90.0 + Double(i) * seg + gap / 2.0
                    let end = -90.0 + Double(i + 1) * seg - gap / 2.0
                    let filled = i < streak.thisWeek
                    ArcSegmentShape(startAngle: .degrees(start), endAngle: .degrees(end))
                        .stroke(
                            filled ? palette.accentColor : palette.surface3,
                            style: StrokeStyle(lineWidth: 6.5, lineCap: .round)
                        )
                        .shadow(color: filled && palette.finish == .vivid ? palette.accentColor.opacity(0.4) : .clear, radius: 5)
                }
                VStack(spacing: 0) {
                    Text("\(streak.thisWeek)")
                        .font(.system(size: 22, weight: .heavy).monospacedDigit())
                        .foregroundStyle(palette.text)
                    Text("of \(goal)")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(palette.text2)
                }
            }
            .frame(width: 78, height: 78)

            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("THIS WEEK")
                        .font(.system(size: 11, weight: .bold))
                        .tracking(0.8)
                        .foregroundStyle(palette.text2)
                    Spacer()
                    HStack(spacing: 4) {
                        Image(systemName: "flame.fill")
                            .font(.system(size: 12, weight: .bold))
                            .foregroundStyle(streak.current > 0 ? palette.accentText : palette.text3)
                        Text("\(streak.current)")
                            .font(.system(size: 13, weight: .bold).monospacedDigit())
                            .foregroundStyle(palette.text)
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(palette.accentSoft))
                }

                Text(remaining == 0 ? "Goal reached" : "\(UnitFormat.plural(remaining, "workout")) to go")
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(palette.text)

                HStack(spacing: 6) {
                    ForEach(0..<7, id: \.self) { i in
                        let d = StatsEngine.addDays(weekStart, i)
                        let trained = trainedDays.contains(d)
                        Text(letters[i])
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(trained ? palette.onAccent : palette.text3)
                            .frame(width: 24, height: 24)
                            .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(trained ? palette.accentColor : palette.surface2))
                    }
                }
            }
        }
        .hevyCard(palette)
    }

    private func bigStatButton(metric: StatsMetric, title: String, value: String) -> some View {
        Button {
            Haptics.tap()
            router.push(.metric(metric))
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(palette.text2)
                Text(value)
                    .font(.system(size: 22, weight: .bold).monospacedDigit())
                    .foregroundStyle(palette.text)
                    .lineLimit(1)
                    .minimumScaleFactor(0.65)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(.plain)
    }

    private func metricRow(icon: String, color: Color, title: String, value: String, metric: StatsMetric) -> some View {
        Button {
            Haptics.tap()
            router.push(.metric(metric))
        } label: {
            HStack(spacing: 12) {
                SettingsTileIcon(systemName: icon, color: color, size: 30)
                Text(title)
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(palette.text)
                Spacer()
                Text(value)
                    .font(.system(size: 15, weight: .semibold).monospacedDigit())
                    .foregroundStyle(palette.text2)
                Image(systemName: "chevron.right")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(palette.text3)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Horizontal 52-Week Snap-Scrolling Day Strip

private struct WeekStripView: View {
    @Binding var selectedDay: Double
    let today: Double
    let trainedDays: Set<Double>
    let palette: AppPalette

    private let letters = ["S", "M", "T", "W", "T", "F", "S"]

    var body: some View {
        let thisWeekStart = StatsEngine.startOfWeek(today)
        let weekStarts: [Double] = (0..<16).reversed().map { StatsEngine.addDays(thisWeekStart, -$0 * 7) }

        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 0) {
                    ForEach(weekStarts, id: \.self) { wkStart in
                        HStack(spacing: 0) {
                            ForEach(0..<7, id: \.self) { offset in
                                let d = StatsEngine.addDays(wkStart, offset)
                                let isFuture = d > today
                                let isSelected = d == selectedDay
                                let hasWorkout = trainedDays.contains(d)
                                let dayNum = Calendar.current.component(.day, from: Date(timeIntervalSince1970: d / 1000.0))

                                Button {
                                    guard !isFuture else { return }
                                    Haptics.tick()
                                    selectedDay = d
                                } label: {
                                    VStack(spacing: 6) {
                                        Text(letters[offset])
                                            .font(.system(size: 12, weight: .semibold))
                                            .foregroundStyle(palette.text2)
                                        Text("\(dayNum)")
                                            .font(.system(size: 16, weight: .bold).monospacedDigit())
                                            .foregroundStyle(isSelected ? palette.onAccent : (isFuture ? palette.text3 : palette.text))
                                            .frame(width: 36, height: 36)
                                            .background(Circle().fill(isSelected ? palette.accentColor : Color.clear))
                                        Circle()
                                            .fill(hasWorkout ? palette.accentColor : Color.clear)
                                            .frame(width: 5, height: 5)
                                    }
                                    .frame(maxWidth: .infinity)
                                }
                                .buttonStyle(.plain)
                                .disabled(isFuture)
                            }
                        }
                        .containerRelativeFrame(.horizontal)
                        .id(wkStart)
                    }
                }
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.paging)
            .onAppear {
                proxy.scrollTo(StatsEngine.startOfWeek(selectedDay), anchor: .center)
            }
            .onChange(of: selectedDay) { _, newDay in
                withAnimation {
                    proxy.scrollTo(StatsEngine.startOfWeek(newDay), anchor: .center)
                }
            }
        }
        .frame(height: 76)
    }
}
