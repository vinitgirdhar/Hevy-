import SwiftUI

public struct MetricDetailView: View {
    @Environment(AppStore.self) private var store
    public let metric: StatsMetric
    public let palette: AppPalette

    @State private var unitMode: StatsEngine.SeriesUnit = .week

    public var body: some View {
        let now = UnitFormat.nowMs()
        let buckets = unitMode == .week ? 8 : 14
        let pts = StatsEngine.series(store.sessions, metric: metric, buckets: buckets, unit: unitMode, now: now)
        let currentVal = pts.last?.value ?? 0
        let activePts = pts.filter { $0.value > 0 }
        let avgVal = activePts.isEmpty ? 0 : activePts.reduce(0.0) { $0 + $1.value } / Double(activePts.count)
        let allSum = StatsEngine.summarize(store.sessions)
        let allVal = StatsEngine.metricValue(allSum, metric)

        let chartData: [(label: String, value: Double)] = pts.map { p in
            let lbl = unitMode == .week
                ? UnitFormat.fmtDate(p.start, style: .dayMonth)
                : String(Calendar.current.component(.day, from: Date(timeIntervalSince1970: p.start / 1000.0)))
            return (lbl, p.value)
        }

        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(alignment: .leading, spacing: 16.2) {
                    SegmentedGlassPicker(
                        options: [(.week, "Weekly"), (.day, "Daily")],
                        selection: $unitMode,
                        palette: palette
                    )

                    VStack(alignment: .leading, spacing: 10.8) {
                        Text(unitMode == .week ? "This week" : "Today")
                            .font(.system(size: 12.6, weight: .semibold))
                            .foregroundStyle(palette.text2)
                        Text(formatMetric(currentVal))
                            .font(.system(size: 36, weight: .heavy).monospacedDigit())
                            .foregroundStyle(palette.text)
                        Text("Avg \(formatMetric(avgVal)) per active \(unitMode == .week ? "week" : "day")")
                            .font(.system(size: 11.7))
                            .foregroundStyle(palette.text2)

                        SimpleBarChartView(data: chartData, palette: palette, height: 170)
                            .padding(.top, 7.2)
                    }
                    .hevyCard(palette)

                    Text("All time")
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(palette.text2)
                        .padding(.horizontal, 3.6)

                    VStack(alignment: .leading, spacing: 5.4) {
                        Text(formatMetric(allVal))
                            .font(.system(size: 27, weight: .heavy).monospacedDigit())
                            .foregroundStyle(palette.text)
                        Text("Across \(UnitFormat.plural(store.sessions.count, "session"))")
                            .font(.system(size: 12.6))
                            .foregroundStyle(palette.text2)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .hevyCard(palette)
                }
                .padding(16)
            }
        }
        .navigationTitle(metric.label)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func formatMetric(_ v: Double) -> String {
        switch metric {
        case .sets, .reps, .exercises:
            return UnitFormat.fmtNum(v.rounded(), maxFractionDigits: 0)
        case .volume:
            return UnitFormat.fmtVolume(v, unit: store.weightUnit)
        case .duration:
            return UnitFormat.fmtDuration(v * 60_000.0)
        case .rest:
            return UnitFormat.fmtRest(v * 1000.0)
        }
    }
}
