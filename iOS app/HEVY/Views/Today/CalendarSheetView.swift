import SwiftUI

public struct CalendarSheetView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    public let palette: AppPalette
    public let onPick: (Double) -> Void

    @State private var monthDate: Date = Date()

    private let cal = Calendar.current
    private let headers = ["S", "M", "T", "W", "T", "F", "S"]

    public var body: some View {
        let todayStart = StatsEngine.startOfDay(UnitFormat.nowMs())
        let comps = cal.dateComponents([.year, .month], from: monthDate)
        let firstOfMonth = cal.date(from: comps) ?? monthDate
        let leadBlanks = cal.component(.weekday, from: firstOfMonth) - 1
        let dayRange = cal.range(of: .day, in: .month, for: firstOfMonth) ?? (1..<31)

        let setsPerDay: [Double: Int] = {
            var map: [Double: Int] = [:]
            for s in store.sessions {
                let d = StatsEngine.startOfDay(s.startedAt)
                let cnt = s.exercises.reduce(0) { $0 + $1.sets.filter(\.done).count }
                map[d, default: 0] += cnt
            }
            return map
        }()

        let monthDays: [Double] = dayRange.compactMap { day -> Double? in
            var c = comps
            c.day = day
            return cal.date(from: c).map { $0.timeIntervalSince1970 * 1000.0 }
        }
        let workoutDayCount = monthDays.filter { (setsPerDay[$0] ?? 0) > 0 }.count

        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(spacing: 16.2) {
                        // Month switcher
                        HStack {
                            Button {
                                Haptics.tick()
                                monthDate = cal.date(byAdding: .month, value: -1, to: monthDate) ?? monthDate
                            } label: {
                                Image(systemName: "chevron.left")
                .accessibilityLabel("Previous")
                                    .hevyFont(14.4, weight: .semibold)
                                    .foregroundStyle(palette.text)
                                    .frame(width: 36, height: 36)
                                    .hevySolid(palette, in: .circle)
                            }
                            .buttonStyle(.hevyPress)

                            Spacer()

                            VStack(spacing: 1.8) {
                                Text(UnitFormat.fmtDate(firstOfMonth.timeIntervalSince1970 * 1000.0, style: .monthYear))
                                    .hevyFont(16.2, weight: .bold)
                                    .foregroundStyle(palette.text)
                                Text("\(UnitFormat.plural(workoutDayCount, "workout day"))")
                                    .hevyFont(11.7)
                                    .foregroundStyle(palette.text2)
                            }

                            Spacer()

                            Button {
                                Haptics.tick()
                                monthDate = cal.date(byAdding: .month, value: 1, to: monthDate) ?? monthDate
                            } label: {
                                Image(systemName: "chevron.right")
                .accessibilityLabel("Next")
                                    .hevyFont(14.4, weight: .semibold)
                                    .foregroundStyle(palette.text)
                                    .frame(width: 36, height: 36)
                                    .hevySolid(palette, in: .circle)
                            }
                            .buttonStyle(.hevyPress)
                        }

                        // 7-column calendar grid
                        let columns = Array(repeating: GridItem(.flexible(), spacing: 5.4), count: 7)
                        VStack(spacing: 10.8) {
                            LazyVGrid(columns: columns, spacing: 5.4) {
                                ForEach(Array(headers.enumerated()), id: \.offset) { _, h in
                                    Text(h)
                                        .hevyFont(10.8, weight: .bold)
                                        .foregroundStyle(palette.text3)
                                }
                            }

                            LazyVGrid(columns: columns, spacing: 9) {
                                ForEach(0..<leadBlanks, id: \.self) { _ in
                                    Color.clear.frame(height: 39.6)
                                }
                                ForEach(monthDays, id: \.self) { d in
                                    let dayNum = cal.component(.day, from: Date(timeIntervalSince1970: d / 1000.0))
                                    let sets = setsPerDay[d] ?? 0
                                    let frac = min(1.0, Double(sets) / 20.0)
                                    let isFuture = d > todayStart
                                    let isToday = d == todayStart

                                    Button {
                                        guard !isFuture else { return }
                                        Haptics.tap()
                                        onPick(d)
                                        dismiss()
                                    } label: {
                                        ZStack {
                                            Circle()
                                                .stroke(palette.surface3, lineWidth: sets > 0 ? 3 : 1)
                                            if sets > 0 {
                                                Circle()
                                                    .trim(from: 0, to: CGFloat(frac))
                                                    .stroke(palette.accentColor, style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
                                                    .rotationEffect(.degrees(-90))
                                            }
                                            Text("\(dayNum)")
                                                .font(.system(size: 12.6, weight: isToday || sets > 0 ? .bold : .medium).monospacedDigit())
                                                .foregroundStyle(isToday ? palette.accentText : (isFuture ? palette.text3 : palette.text))
                                        }
                                        .frame(width: 36, height: 36)
                                    }
                                    .buttonStyle(.hevyPress)
                                    .disabled(isFuture)
                                }
                            }
                        }
                        .hevyCard(palette)
                    }
                    .padding(16)
                }
            }
            .navigationTitle("Calendar")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
        }
    }
}
