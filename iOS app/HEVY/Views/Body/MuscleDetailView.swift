import SwiftUI

public struct MuscleDetailView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss

    public let muscleId: MuscleId
    public let at: Double
    public let palette: AppPalette

    @State private var showHow: Bool = false

    public var body: some View {
        let prof = MuscleCatalog.profile(muscleId)
        let recProf = RecoveryProfile.from(store.profile)
        let cal = RecoveryEngine.calibration(store.sessions)
        let statuses = RecoveryEngine.analyzeMuscles(sessions: store.allSessionsWithActive, exercises: store.exerciseMap, at: at, profile: recProf)
        let status = statuses.first(where: { $0.id == muscleId })!
        let caps = RecoveryEngine.personalCapacity(sessions: store.allSessionsWithActive, exercises: store.exerciseMap, at: at)
        let scale = RecoveryEngine.halfLifeScale(recProf)
        let effHalfLife = Int((prof.halfLife * scale).rounded())
        let effCap = caps[muscleId] ?? prof.capacity

        let ringColor = cal.calibrated ? (status.state == .fresh ? palette.good : BodyColors.freshColor(status.pct)) : palette.text3
        let shares = RegionEngine.regionShares(muscle: muscleId, sessions: store.allSessionsWithActive, exercises: store.exerciseMap, at: at)
        let hasRegionWork = (shares?.reduce(0) { $0 + $1.sets } ?? 0) > 0
        let totalRegionSets = shares?.reduce(0) { $0 + $1.sets } ?? 0
        let weakestRegion: RegionShare? = {
            guard let shares, !shares.isEmpty, totalRegionSets >= 6 else { return nil }
            let lowest = shares.min(by: { $0.share < $1.share })
            if let lowest, lowest.share < 0.6 / Double(shares.count) { return lowest }
            return nil
        }()

        // 7-day bar chart
        let weekBars: [(label: String, value: Double)] = (0..<7).map { offset in
            let d = StatsEngine.addDays(StatsEngine.startOfDay(at), -(6 - offset))
            let dayEnd = StatsEngine.addDays(d, 1)
            let daySessions = store.allSessionsWithActive.filter { $0.startedAt >= d && $0.startedAt < dayEnd }
            var sets = 0.0
            for s in daySessions {
                for e in s.exercises {
                    guard let ex = store.exerciseMap[e.exerciseId] else { continue }
                    let role = ex.primary.contains(muscleId) ? 1.0 : (ex.secondary.contains(muscleId) ? 0.5 : 0.0)
                    guard role > 0 else { continue }
                    sets += Double(e.sets.filter { $0.done && !$0.isWarmup }.count) * role
                }
            }
            let fmt = DateFormatter()
            fmt.dateFormat = "EEE"
            let lbl = fmt.string(from: Date(timeIntervalSince1970: d / 1000.0))
            return (String(lbl.prefix(1)), sets)
        }

        // Up to 6 primary exercises: recently trained first, then staples
        let trainExercises: [Exercise] = {
            let primaryEx = store.exercises.filter { $0.primary.contains(muscleId) }
            let lastTime: [String: Double] = Dictionary(uniqueKeysWithValues: primaryEx.compactMap { ex in
                HistoryEngine.loggedSets(store.sessions, exerciseId: ex.id).last.map { (ex.id, $0.t) }
            })
            return primaryEx.sorted { a, b in
                let ta = lastTime[a.id] ?? 0
                let tb = lastTime[b.id] ?? 0
                if ta != tb { return ta > tb }
                let sa = ExerciseCatalog.shared.stapleIds.contains(a.id) ? 1 : 0
                let sb = ExerciseCatalog.shared.stapleIds.contains(b.id) ? 1 : 0
                if sa != sb { return sa > sb }
                return a.name < b.name
            }.prefix(6).map { $0 }
        }()

        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(alignment: .leading, spacing: 16.2) {
                        // Hero Gauge Card
                        VStack(spacing: 10.8) {
                            RecoveryRingView(
                                pct: cal.calibrated ? status.pct : Int((Double(cal.done) / Double(cal.needed) * 100.0).rounded()),
                                color: ringColor,
                                centerTitle: cal.calibrated ? "\(status.pct)%" : "\(cal.done)/\(cal.needed)",
                                centerSub: cal.calibrated ? status.state.label : "Calibrating",
                                palette: palette
                            )

                            Text(
                                cal.calibrated
                                    ? (status.readyInH > 0 ? "Ready to train again in ~\(status.readyInH) hours" : "Recovered and ready to train")
                                    : "Recovery shows after \(cal.needed) logged workouts"
                            )
                            .font(.system(size: 12.6, weight: .medium))
                            .foregroundStyle(palette.text2)
                        }
                        .frame(maxWidth: .infinity)
                        .hevyCard(palette)

                        // Recovery Curve (-72h..+72h)
                        if cal.calibrated {
                            VStack(alignment: .leading, spacing: 9) {
                                Text("Recovery")
                                    .font(.system(size: 14.4, weight: .bold))
                                    .foregroundStyle(palette.text)
                                RecoveryCurveView(
                                    muscleId: muscleId,
                                    sessions: store.allSessionsWithActive,
                                    exercises: store.exerciseMap,
                                    at: at,
                                    profile: recProf,
                                    palette: palette
                                )
                            }
                            .hevyCard(palette)
                        }

                        // 3 Metric Tiles
                        HStack(spacing: 9) {
                            tile("Last trained", status.lastTrained.map { UnitFormat.ago($0, now: at) } ?? "—")
                            tile("Sets this week", UnitFormat.fmtNum(status.weeklySets))
                            tile("Load", status.weeklyLoad > 0 ? UnitFormat.fmtVolume(Double(status.weeklyLoad), unit: store.weightUnit) : "—")
                        }

                        // This Week 7-day bars
                        VStack(alignment: .leading, spacing: 9) {
                            HStack {
                                Text("This week")
                                    .font(.system(size: 14.4, weight: .bold))
                                    .foregroundStyle(palette.text)
                                Spacer()
                                Text("Target 10–20 sets")
                                    .font(.system(size: 10.8, weight: .medium))
                                    .foregroundStyle(palette.text2)
                            }
                            SimpleBarChartView(data: weekBars, palette: palette, height: 128)
                        }
                        .hevyCard(palette)

                        // Regional Breakdown (Chest / Delts / Upper Back / Abs)
                        if let shares, hasRegionWork {
                            VStack(alignment: .leading, spacing: 12.6) {
                                Text("Which part you train")
                                    .font(.system(size: 14.4, weight: .bold))
                                    .foregroundStyle(palette.text)

                                HStack(spacing: 14.4) {
                                    RegionFigureView(muscle: muscleId, shares: shares, color: palette.accentColor, palette: palette)
                                    VStack(spacing: 9) {
                                        ForEach(shares) { sh in
                                            let pct = Int((sh.share * 100.0).rounded())
                                            VStack(alignment: .leading, spacing: 3.6) {
                                                HStack {
                                                    Text(sh.name)
                                                        .font(.system(size: 11.7, weight: .semibold))
                                                        .foregroundStyle(palette.text)
                                                    Spacer()
                                                    Text("\(pct)%")
                                                        .font(.system(size: 11.7, weight: .bold).monospacedDigit())
                                                        .foregroundStyle(palette.accentText)
                                                }
                                                GeometryReader { geo in
                                                    ZStack(alignment: .leading) {
                                                        Capsule().fill(palette.surface3)
                                                        Capsule()
                                                            .fill(palette.accentColor)
                                                            .frame(width: geo.size.width * CGFloat(sh.share))
                                                    }
                                                }
                                                .frame(height: 5.4)
                                            }
                                        }
                                    }
                                }

                                if let weak = weakestRegion {
                                    let fixes = RegionEngine.exercisesFor(muscle: muscleId, region: weak.id, list: store.exercises, staples: ExerciseCatalog.shared.stapleIds).prefix(3)
                                    VStack(alignment: .leading, spacing: 7.2) {
                                        Text("\(weak.name) gets the least work over the last 4 weeks. Try adding:")
                                            .font(.system(size: 11.7))
                                            .foregroundStyle(palette.text2)
                                        ScrollView(.horizontal, showsIndicators: false) {
                                            HStack(spacing: 7.2) {
                                                ForEach(Array(fixes)) { ex in
                                                    Button {
                                                        dismiss()
                                                        router.push(.exercise(id: ex.id, pane: .sets))
                                                    } label: {
                                                        Text(ex.name)
                                                            .font(.system(size: 11.7, weight: .semibold))
                                                            .foregroundStyle(palette.accentText)
                                                            .padding(.horizontal, 10.8)
                                                            .padding(.vertical, 6.3)
                                                            .background(Capsule().fill(palette.accentSoft))
                                                    }
                                                    .buttonStyle(.hevyPress)
                                                }
                                            }
                                        }
                                    }
                                    .padding(.top, 3.6)
                                }
                            }
                            .hevyCard(palette)
                        }

                        // Train {muscle} list
                        if !trainExercises.isEmpty {
                            Text("Train \(prof.name)")
                                .font(.system(size: 15.3, weight: .bold))
                                .foregroundStyle(palette.text)

                            VStack(spacing: 0) {
                                ForEach(Array(trainExercises.enumerated()), id: \.element.id) { idx, ex in
                                    let last = HistoryEngine.loggedSets(store.sessions, exerciseId: ex.id).last
                                    Button {
                                        dismiss()
                                        router.push(.exercise(id: ex.id, pane: .sets))
                                    } label: {
                                        HStack(spacing: 10.8) {
                                            ExerciseAnatomyThumb(exercise: ex, model: store.profile.bodyModel, palette: palette, size: CGSize(width: 44, height: 50))
                                            VStack(alignment: .leading, spacing: 1.8) {
                                                Text(ex.name)
                                                    .font(.system(size: 14.4, weight: .semibold))
                                                    .foregroundStyle(palette.text)
                                                Text(last.map { UnitFormat.fmtSet($0.set, unit: store.weightUnit) } ?? "Not done yet")
                                                    .font(.system(size: 11.7))
                                                    .foregroundStyle(palette.text2)
                                            }
                                            Spacer()
                                            Image(systemName: "chevron.right")
                                                .font(.system(size: 10.8, weight: .semibold))
                                                .foregroundStyle(palette.text3)
                                        }
                                        .padding(10.8)
                                    }
                                    .buttonStyle(.hevyPress)

                                    if idx < trainExercises.count - 1 {
                                        Divider().overlay(palette.sep)
                                    }
                                }
                            }
                            .hevyGroup(palette)
                        }

                        // Collapsible "How this is calculated"
                        DisclosureGroup("How this is calculated", isExpanded: $showHow) {
                            VStack(alignment: .leading, spacing: 7.2) {
                                Text("Each working set adds fatigue scaled by proximity to your best e1RM (or logged effort), drop/failure tags, eccentric stretch, novelty, and session rating. Primary muscles take 100%, secondary muscles take 50%.")
                                Text("Your personal half-life for \(prof.name): ~\(effHalfLife)h (adjusted for age, sex & experience). Your calibrated session capacity: \(UnitFormat.fmtNum(effCap)) hard sets.")
                            }
                            .font(.system(size: 11.7))
                            .foregroundStyle(palette.text2)
                            .padding(.top, 7.2)
                        }
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(palette.text)
                        .tint(palette.accentText)
                        .hevyCard(palette)
                    }
                    .padding(16)
                }
            }
            .navigationTitle(prof.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
        }
    }

    private func tile(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 3.6) {
            Text(title)
                .font(.system(size: 10.8, weight: .medium))
                .foregroundStyle(palette.text2)
                .lineLimit(1)
            Text(value)
                .font(.system(size: 15.3, weight: .bold).monospacedDigit())
                .foregroundStyle(palette.text)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .hevyCard(palette, cornerRadius: 16.2, padding: 12)
    }
}
