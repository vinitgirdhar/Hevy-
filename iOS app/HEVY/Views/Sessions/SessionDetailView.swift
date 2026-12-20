import SwiftUI

public struct SessionDetailView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let sessionId: String
    public let palette: AppPalette

    private var session: Session? {
        store.sessions.first(where: { $0.id == sessionId })
    }

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            if let s = session {
                let unit = store.weightUnit
                let recap = RecapEngine.workoutRecap(
                    session: s,
                    all: store.sessions,
                    exercises: store.exerciseMap,
                    profile: RecoveryProfile.from(store.profile)
                )
                let sum = StatsEngine.summarize([s])
                let prs = Set(StatsEngine.sessionPRs(s, all: store.sessions))
                let doneExercises = s.exercises.filter { $0.sets.contains(where: \.done) }

                ScrollView {
                    VStack(alignment: .leading, spacing: 16.2) {
                        // Header date, title, rating pill
                        VStack(alignment: .leading, spacing: 5.4) {
                            Text("\(UnitFormat.fmtDate(s.startedAt, style: .shortWithYear)) · \(UnitFormat.fmtTime(s.startedAt))")
                                .font(.system(size: 12.6, weight: .medium))
                                .foregroundStyle(palette.text2)

                            Text(s.name)
                                .font(.system(size: 28.8, weight: .heavy))
                                .foregroundStyle(palette.text)

                            if let rating = s.rating {
                                let meta = WorkoutRatings.meta(for: rating)
                                HStack(spacing: 5.4) {
                                    if rating == 6 {
                                        Image(systemName: "flame.fill")
                                            .foregroundStyle(Color(hex: "#ff7a1a"))
                                    }
                                    Text("\(meta.name) · \(rating)/6")
                                        .font(.system(size: 11.7, weight: .bold))
                                        .foregroundStyle(rating == 6 ? Color(hex: "#ff9a2a") : palette.accentText)
                                }
                                .padding(.horizontal, 10.8)
                                .padding(.vertical, 5.4)
                                .background(Capsule().fill((rating == 6 ? Color(hex: "#ff7a1a") : palette.accentColor).opacity(0.16)))
                                .padding(.top, 1.8)
                            }
                        }

                        // Scrubbable Recap Hero
                        RecapHeroView(session: s, recap: recap, exercises: store.exerciseMap, unit: unit, palette: palette)

                        Text(recap.nth == 1 ? "Your first \(s.name) workout" : "\(s.name) workout #\(recap.nth)")
                            .font(.system(size: 11.7, weight: .medium))
                            .foregroundStyle(palette.text2)
                            .frame(maxWidth: .infinity, alignment: .center)

                        // 3-col tiles: Duration, Avg rest, Records
                        HStack(spacing: 9) {
                            metricTile("Duration", value: sum.durationMs > 0 ? UnitFormat.fmtDuration(sum.durationMs) : "—")
                            metricTile("Avg rest", value: UnitFormat.fmtRest(sum.avgRestMs))
                            metricTile(prs.count == 1 ? "Record" : "Records", value: "\(prs.count)", highlight: !prs.isEmpty)
                        }

                        // Top Set Card
                        if let best = recap.best, best.e1rm > 0 {
                            let exName = store.exerciseMap[best.exerciseId]?.name ?? best.exerciseId
                            let hist = recap.history[best.exerciseId]
                            let priorBest = hist?.bestBefore ?? 0
                            let pctOfBest = priorBest > 0 ? Int(((best.e1rm / priorBest) * 100.0).rounded()) : 100
                            let statusLine: String = {
                                if priorBest <= 0 { return "First time logged" }
                                if best.e1rm > priorBest {
                                    let gain = Int((((best.e1rm - priorBest) / priorBest) * 100.0).rounded())
                                    return "New best · +\(max(1, gain))%"
                                }
                                return "\(pctOfBest)% of your best"
                            }()

                            Button {
                                Haptics.tap()
                                router.push(.exercise(id: best.exerciseId, pane: .sets))
                            } label: {
                                VStack(alignment: .leading, spacing: 9) {
                                    HStack {
                                        Text("TOP SET")
                                            .font(.system(size: 9.9, weight: .heavy))
                                            .tracking(1.2)
                                            .foregroundStyle(palette.accentText)
                                        Spacer()
                                        Text(statusLine)
                                            .font(.system(size: 10.8, weight: .semibold))
                                            .foregroundStyle(best.e1rm > priorBest && priorBest > 0 ? palette.gold : palette.text2)
                                    }
                                    HStack(alignment: .firstTextBaseline) {
                                        VStack(alignment: .leading, spacing: 1.8) {
                                            Text(exName)
                                                .font(.system(size: 16.2, weight: .bold))
                                                .foregroundStyle(palette.text)
                                            Text(UnitFormat.fmtSet(best.set, unit: unit))
                                                .font(.system(size: 12.6, weight: .medium))
                                                .foregroundStyle(palette.text2)
                                        }
                                        Spacer()
                                        VStack(alignment: .trailing, spacing: 1.8) {
                                            Text(UnitFormat.fmtWeight(best.e1rm, unit: unit))
                                                .font(.system(size: 21.6, weight: .heavy).monospacedDigit())
                                                .foregroundStyle(palette.text)
                                            Text("est. 1RM")
                                                .font(.system(size: 9.9, weight: .semibold))
                                                .foregroundStyle(palette.text2)
                                        }
                                    }
                                    GeometryReader { geo in
                                        ZStack(alignment: .leading) {
                                            Capsule().fill(palette.surface3)
                                            Capsule()
                                                .fill(best.e1rm > priorBest && priorBest > 0 ? palette.gold : palette.accentColor)
                                                .frame(width: min(geo.size.width, geo.size.width * CGFloat(pctOfBest) / 100.0))
                                        }
                                    }
                                    .frame(height: 5.4)
                                }
                                .hevyCard(palette)
                            }
                            .buttonStyle(.hevyPress)
                        }

                        // Muscles worked card
                        if !recap.muscles.isEmpty {
                            let nowMs = UnitFormat.nowMs()
                            VStack(alignment: .leading, spacing: 10.8) {
                                Text("Muscles worked")
                                    .font(.system(size: 15.3, weight: .bold))
                                    .foregroundStyle(palette.text)

                                ForEach(recap.muscles) { m in
                                    let readyStr: String = {
                                        let remH = Int(ceil((m.readyAt - nowMs) / RecoveryEngine.hourMs))
                                        if remH <= 0 { return "Ready now" }
                                        if remH < 24 { return "Ready in \(remH)h" }
                                        return "Ready \(UnitFormat.fmtDate(m.readyAt, style: .short))"
                                    }()
                                    let totalWk = m.weekBefore + m.today
                                    VStack(alignment: .leading, spacing: 4.5) {
                                        HStack {
                                            Text(m.name)
                                                .font(.system(size: 13.5, weight: .semibold))
                                                .foregroundStyle(palette.text)
                                            Text("+\(UnitFormat.fmtNum(m.today))")
                                                .font(.system(size: 11.7, weight: .bold).monospacedDigit())
                                                .foregroundStyle(palette.accentText)
                                            Spacer()
                                            Text(readyStr)
                                                .font(.system(size: 10.8, weight: .medium))
                                                .foregroundStyle(palette.text2)
                                        }
                                        GeometryReader { geo in
                                            let maxBar = max(RecapEngine.weeklyTarget, totalWk)
                                            let prevW = geo.size.width * CGFloat(m.weekBefore / maxBar)
                                            let todayW = geo.size.width * CGFloat(m.today / maxBar)
                                            ZStack(alignment: .leading) {
                                                Capsule().fill(palette.surface3)
                                                HStack(spacing: 0.9) {
                                                    if prevW > 0 {
                                                        Capsule().fill(palette.text3).frame(width: prevW)
                                                    }
                                                    Capsule().fill(palette.accentColor).frame(width: todayW)
                                                }
                                            }
                                        }
                                        .frame(height: 6.3)
                                    }
                                }

                                Text("Bar fills toward the 10-set weekly target (earlier this week + today).")
                                    .font(.system(size: 10.8))
                                    .foregroundStyle(palette.text3)
                            }
                            .hevyCard(palette)
                        }

                        // Exercises breakdown
                        if !doneExercises.isEmpty {
                            Text("Exercises")
                                .font(.system(size: 16.2, weight: .bold))
                                .foregroundStyle(palette.text)
                                .padding(.top, 3.6)

                            ForEach(doneExercises) { ex in
                                exerciseBreakdownCard(ex, session: s, recap: recap, isPR: prs.contains(ex.exerciseId), unit: unit)
                            }
                        }

                        // Delete Session
                        Button {
                            store.confirm("Delete this session permanently? This cannot be undone.", okTitle: "Delete", destructive: true) {
                                store.deleteSession(s.id)
                                router.pop()
                            }
                        } label: {
                            Text("Delete Session")
                                .font(.system(size: 14.4, weight: .semibold))
                                .foregroundStyle(palette.bad)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 13.5)
                                .background(RoundedRectangle(cornerRadius: 14.4, style: .continuous).fill(palette.bad.opacity(0.12)))
                        }
                        .buttonStyle(.hevyPress)
                        .padding(.top, 7.2)
                    }
                    .padding(16)
                }
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            Haptics.tap()
                            router.present(.share(.session(id: s.id)))
                        } label: {
                            Label("Share", systemImage: "square.and.arrow.up")
                                .labelStyle(.titleAndIcon)
                                .font(.system(size: 12.6, weight: .semibold))
                        }
                    }
                }
            } else {
                Text("Session not found")
                    .foregroundStyle(palette.text2)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
    }

    private func metricTile(_ title: String, value: String, highlight: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 3.6) {
            Text(title)
                .font(.system(size: 10.8, weight: .semibold))
                .foregroundStyle(palette.text2)
            Text(value)
                .font(.system(size: 18, weight: .bold).monospacedDigit())
                .foregroundStyle(highlight ? palette.gold : palette.text)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .hevyCard(palette, cornerRadius: 16.2, padding: 14)
    }

    private func exerciseBreakdownCard(_ ex: SessionExercise, session: Session, recap: WorkoutRecap, isPR: Bool, unit: WeightUnit) -> some View {
        let exName = store.exerciseMap[ex.exerciseId]?.name ?? ex.exerciseId
        let doneSets = ex.sets.filter(\.done)
        let workingSets = doneSets.filter { !$0.isWarmup }
        let topE1RM = workingSets.map(RecapEngine.setE1rm).max() ?? 0
        let vol = workingSets.reduce(0.0) { $0 + BodyweightMath.load($1) * Double($1.reps) }
        let hist = recap.history[ex.exerciseId]
        let deltaLabel: String = {
            guard let lastTop = hist?.lastTop, lastTop > 0, topE1RM > 0 else { return "New" }
            let pct = Int((((topE1RM - lastTop) / lastTop) * 100.0).rounded())
            if pct == 0 { return "Same as last" }
            return pct > 0 ? "↑ \(pct)%" : "↓ \(abs(pct))%"
        }()

        let workNumbers: [Int?] = {
            var n = 0
            return doneSets.map { st in
                if st.isWarmup { return nil }
                n += 1
                return n
            }
        }()
        return VStack(alignment: .leading, spacing: 9) {
            Button {
                Haptics.tap()
                router.push(.exercise(id: ex.exerciseId, pane: .sets))
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2.7) {
                        Text(exName)
                            .font(.system(size: 15.3, weight: .bold))
                            .foregroundStyle(palette.text)
                        Text("\(UnitFormat.plural(doneSets.count, "set"))\(vol > 0 ? " · \(UnitFormat.fmtVolume(vol, unit: unit))" : "")")
                            .font(.system(size: 11.7))
                            .foregroundStyle(palette.text2)
                    }
                    Spacer()
                    Text(deltaLabel)
                        .font(.system(size: 10.8, weight: .bold))
                        .foregroundStyle(deltaLabel.hasPrefix("↑") ? palette.good : palette.text2)
                    Image(systemName: "chevron.right")
                        .font(.system(size: 10.8, weight: .semibold))
                        .foregroundStyle(palette.text3)
                }
            }
            .buttonStyle(.hevyPress)

            Divider().overlay(palette.sep)

            ForEach(Array(doneSets.enumerated()), id: \.element.id) { idx, st in
                let isTopPR: Bool = {
                    guard isPR && !st.isWarmup && topE1RM > 0 else { return false }
                    return RecapEngine.setE1rm(st) == topE1RM
                }()
                let idxLabel: String = st.isWarmup ? "W" : (workNumbers[idx].map(String.init) ?? "1")
                let est = RecapEngine.setE1rm(st)
                let relStrength = topE1RM > 0 ? max(0.08, min(1.0, (est / topE1RM - 0.7) / 0.3)) : 0.0

                HStack(spacing: 9) {
                    if isTopPR {
                        Image(systemName: "trophy.fill")
                            .font(.system(size: 10.8))
                            .foregroundStyle(palette.gold)
                            .frame(width: 19.8)
                    } else {
                        Text(idxLabel)
                            .font(.system(size: 11.7, weight: .bold).monospacedDigit())
                            .foregroundStyle(st.isWarmup ? palette.warn : palette.text3)
                            .frame(width: 19.8)
                    }

                    Text(UnitFormat.fmtSet(st, unit: unit))
                        .font(.system(size: 13.5, weight: .semibold).monospacedDigit())
                        .foregroundStyle(palette.text)

                    Spacer()

                    if !st.isWarmup && est > 0 {
                        Capsule()
                            .fill(palette.surface3)
                            .frame(width: 39.6, height: 4.5)
                            .overlay(alignment: .leading) {
                                Capsule()
                                    .fill(isTopPR ? palette.gold : palette.accentColor)
                                    .frame(width: 44 * CGFloat(relStrength))
                            }
                        Text(UnitFormat.fmtWeight(est, unit: unit))
                            .font(.system(size: 10.8, weight: .medium).monospacedDigit())
                            .foregroundStyle(palette.text2)
                            .frame(width: 52.2, alignment: .trailing)
                    } else if let eff = st.effort {
                        Text("\(eff)/5")
                            .font(.system(size: 11.7, weight: .bold).monospacedDigit())
                            .foregroundStyle(palette.accentText)
                    }
                }
            }
        }
        .hevyCard(palette)
    }
}
