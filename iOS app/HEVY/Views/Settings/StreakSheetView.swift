import SwiftUI

public struct StreakSheetView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    public var body: some View {
        let now = UnitFormat.nowMs()
        let info = StatsEngine.weeklyStreak(store.sessions, goal: store.profile.weeklyGoal, now: now)
        let goal = max(1, info.goal)
        let remaining = max(0, goal - info.thisWeek)

        // Last 12 weeks session counts
        let thisWeekStart = StatsEngine.startOfWeek(now)
        let weeks: [(start: Double, count: Int)] = (0..<12).map { i in
            let wStart = StatsEngine.addDays(thisWeekStart, -(11 - i) * 7)
            let wEnd = StatsEngine.addDays(wStart, 7)
            let c = store.sessions.filter { $0.startedAt >= wStart && $0.startedAt < wEnd }.count
            return (wStart, c)
        }

        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(alignment: .leading, spacing: 16.2) {
                        // Hero Flame Card
                        VStack(spacing: 10.8) {
                            ZStack {
                                Circle()
                                    .fill(info.current > 0 ? palette.accentSoft : palette.surface2)
                                    .frame(width: 75.6, height: 75.6)
                                Image(systemName: "flame.fill")
                                    .font(.system(size: 36, weight: .bold))
                                    .foregroundStyle(info.current > 0 ? palette.accentText : palette.text3)
                            }
                            Text("\(info.current)")
                                .font(.system(size: 48.6, weight: .heavy).monospacedDigit())
                                .foregroundStyle(palette.text)
                            Text("week streak")
                                .font(.system(size: 14.4, weight: .semibold))
                                .foregroundStyle(palette.text2)

                            HStack(spacing: 5.4) {
                                ForEach(0..<goal, id: \.self) { i in
                                    Capsule()
                                        .fill(i < info.thisWeek ? palette.accentColor : palette.surface3)
                                        .frame(height: 7.2)
                                }
                            }
                            .padding(.horizontal, 21.6)
                            .padding(.top, 5.4)

                            Text(
                                remaining == 0
                                    ? "This week is locked in 🔒"
                                    : "\(UnitFormat.plural(remaining, "more workout")) this week to extend it"
                            )
                            .font(.system(size: 12.6, weight: .medium))
                            .foregroundStyle(remaining == 0 ? palette.good : palette.text2)
                        }
                        .frame(maxWidth: .infinity)
                        .hevyCard(palette)

                        // Goal Stepper Card
                        Text("Goal")
                            .font(.system(size: 12.6, weight: .semibold))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 3.6)

                        HStack {
                            VStack(alignment: .leading, spacing: 2.7) {
                                Text("Workouts per week")
                                    .font(.system(size: 14.4, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                Text("Weeks run Sunday → Saturday")
                                    .font(.system(size: 11.7))
                                    .foregroundStyle(palette.text2)
                            }
                            Spacer()
                            HevyStepper(
                                value: Binding(
                                    get: { store.profile.weeklyGoal },
                                    set: { g in store.updateProfile { $0.weeklyGoal = g } }
                                ),
                                range: 1...7,
                                palette: palette
                            )
                        }
                        .hevyCard(palette)

                        // Last 12 weeks bar chart
                        HStack {
                            Text("Last 12 weeks")
                                .font(.system(size: 12.6, weight: .semibold))
                                .foregroundStyle(palette.text2)
                            Spacer()
                            Label("best \(info.best)", systemImage: "trophy.fill")
                                .font(.system(size: 11.7, weight: .bold))
                                .foregroundStyle(palette.gold)
                        }
                        .padding(.horizontal, 3.6)

                        VStack(spacing: 9) {
                            HStack(alignment: .bottom, spacing: 5.4) {
                                ForEach(Array(weeks.enumerated()), id: \.offset) { _, wk in
                                    let met = wk.count >= goal
                                    let frac = min(1.0, Double(wk.count) / 7.0)
                                    let col: Color = met ? palette.accentColor : (wk.count > 0 ? palette.text2 : palette.surface3)
                                    VStack(spacing: 3.6) {
                                        Spacer(minLength: 0)
                                        Text(wk.count > 0 ? "\(wk.count)" : "")
                                            .font(.system(size: 9, weight: .bold).monospacedDigit())
                                            .foregroundStyle(met ? palette.accentText : palette.text3)
                                        RoundedRectangle(cornerRadius: 4.5, style: .continuous)
                                            .fill(col)
                                            .frame(height: max(6, CGFloat(frac) * 110))
                                    }
                                    .frame(maxWidth: .infinity)
                                }
                            }
                            .frame(height: 118.8)

                            HStack {
                                Text(UnitFormat.fmtDate(weeks.first?.start ?? now, style: .dayMonth))
                                Spacer()
                                Text("This week")
                            }
                            .font(.system(size: 9.9, weight: .medium))
                            .foregroundStyle(palette.text3)
                        }
                        .hevyCard(palette)
                    }
                    .padding(16)
                }
            }
            .navigationTitle("Streak")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
        }
    }
}
