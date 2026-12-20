import SwiftUI

public struct BodyTabView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let palette: AppPalette

    public enum FreshFilter: String, CaseIterable, Identifiable {
        case all, recovered, fatigued, depleted

        public var id: String { rawValue }
        var label: String {
            switch self {
            case .all: "All"
            case .recovered: "Recovered"
            case .fatigued: "Fatigued"
            case .depleted: "Depleted"
            }
        }
    }

    @State private var mode: BodyMapMode = .freshness
    @State private var filter: FreshFilter = .all
    @State private var day: Double = StatsEngine.startOfDay(UnitFormat.nowMs())
    @State private var ascending: Bool = false

    private var today: Double { StatsEngine.startOfDay(UnitFormat.nowMs()) }
    private var isToday: Bool { day >= today }
    private var atTimestamp: Double {
        isToday ? UnitFormat.nowMs() : (StatsEngine.addDays(day, 1) - 1000.0)
    }

    public var body: some View {
        let cal = RecoveryEngine.calibration(store.sessions)
        let statuses = RecoveryEngine.analyzeMuscles(
            sessions: store.allSessionsWithActive,
            exercises: store.exerciseMap,
            at: atTimestamp,
            profile: RecoveryProfile.from(store.profile)
        )
        let maxLoad = statuses.map(\.weeklyLoad).max() ?? 0
        let ready = RecoveryEngine.suggestNext(
            statuses: statuses,
            routines: store.routines,
            exercises: store.exerciseMap,
            calibrated: cal.calibrated
        )

        let filtered: [MuscleStatus] = statuses.filter { st in
            guard mode == .freshness else { return true }
            switch filter {
            case .all: return true
            case .recovered: return st.state == .recovered || st.state == .fresh
            case .fatigued: return st.state == .fatigued
            case .depleted: return st.state == .depleted
            }
        }

        let sorted: [MuscleStatus] = filtered.sorted { a, b in
            let lhs: Double
            let rhs: Double
            switch mode {
            case .freshness: lhs = Double(a.pct); rhs = Double(b.pct)
            case .volume: lhs = a.weeklySets; rhs = b.weeklySets
            case .load: lhs = Double(a.weeklyLoad); rhs = Double(b.weeklyLoad)
            }
            return ascending ? lhs < rhs : lhs > rhs
        }

        let mapColors: [MuscleId: Color] = {
            var out: [MuscleId: Color] = [:]
            let allowedIds = Set(filtered.map(\.id))
            for st in statuses where allowedIds.contains(st.id) {
                if mode == .freshness && !cal.calibrated { continue }
                if let c = BodyColors.muscleColor(st, mode: mode, maxLoad: maxLoad, accent: palette.accentColor) {
                    out[st.id] = c
                }
            }
            return out
        }()

        ZStack(alignment: .bottom) {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(alignment: .leading, spacing: 12.6) {
            // Readiness suggestion (inline, never covers the list)
            Group {
                if let ready {
                    if let rid = ready.routineId {
                        Button {
                            Haptics.tap()
                            router.push(.routine(id: rid))
                        } label: {
                            readinessPillLabel(icon: "safari.fill", text: "Ready for \(ready.label) · \(ready.score)%", chevron: true)
                        }
                        .buttonStyle(.hevyPress)
                    } else {
                        readinessPillLabel(icon: "safari.fill", text: "Ready for \(ready.label) · \(ready.score)%", chevron: false)
                    }
                } else {
                    readinessPillLabel(icon: "sparkles", text: "Learning your body · \(cal.done)/\(cal.needed) workouts", chevron: false)
                }
            }
            .frame(maxWidth: .infinity)

                    // 3 mode chips (matching screenshot 02-recovery.png)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 7.2) {
                            ForEach(BodyMapMode.allCases) { m in
                                let on = mode == m
                                Button {
                                    Haptics.tick()
                                    withAnimation(.snappy(duration: 0.25)) { mode = m }
                                } label: {
                                    Text(m.label)
                                        .font(.system(size: 12.6, weight: .semibold))
                                        .foregroundStyle(on ? (palette.isDark ? .black : .white) : palette.text)
                                        .padding(.horizontal, 16)
                                        .padding(.vertical, 9)
                                        .background(Capsule().fill(on ? palette.text : palette.surface))
                                }
                                .buttonStyle(.hevyPress)
                            }
                        }
                    }

                    // Interactive Dual Front + Back Anatomy Map
                    BodyMapView(
                        model: store.profile.bodyModel,
                        colors: mapColors,
                        palette: palette,
                        height: 332
                    ) { muscle in
                        router.present(.muscle(id: muscle, at: atTimestamp))
                    }

                    // Freshness state filter chips
                    if mode == .freshness {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 7.2) {
                                ForEach(FreshFilter.allCases) { f in
                                    let on = filter == f
                                    Button {
                                        Haptics.tick()
                                        withAnimation(.snappy(duration: 0.25)) { filter = f }
                                    } label: {
                                        HStack(spacing: 5.4) {
                                            if f != .all {
                                                Circle()
                                                    .fill(dotColor(for: f))
                                                    .frame(width: 7.2, height: 7.2)
                                            }
                                            Text(f.label)
                                                .font(.system(size: 12.6, weight: .semibold))
                                                .foregroundStyle(on ? (palette.isDark ? .black : .white) : palette.text)
                                        }
                                        .padding(.horizontal, 12.6)
                                        .padding(.vertical, 8.1)
                                        .background(Capsule().fill(on ? palette.text : palette.surface))
                                    }
                                    .buttonStyle(.hevyPress)
                                }
                            }
                        }
                    }

                    // Date Navigator Bar
                    HStack(spacing: 7.2) {
                        Button {
                            Haptics.tick()
                            day = StatsEngine.addDays(day, -1)
                        } label: {
                            Image(systemName: "chevron.left")
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.text)
                                .frame(width: 37.8, height: 37.8)
                                .hevySolid(palette, in: .circle)
                        }
                        .buttonStyle(.hevyPress)

                        Button {
                            Haptics.tap()
                            day = today
                        } label: {
                            Text(dateBarLabel)
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.text)
                                .frame(maxWidth: .infinity)
                                .frame(height: 37.8)
                                .hevySolid(palette, in: .capsule)
                        }
                        .buttonStyle(.hevyPress)

                        Button {
                            Haptics.tap()
                            router.present(.calendar(CalendarRequest { picked in
                                day = picked
                            }))
                        } label: {
                            Image(systemName: "calendar")
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.text)
                                .frame(width: 37.8, height: 37.8)
                                .hevySolid(palette, in: .circle)
                        }
                        .buttonStyle(.hevyPress)

                        Button {
                            guard !isToday else { return }
                            Haptics.tick()
                            day = min(today, StatsEngine.addDays(day, 1))
                        } label: {
                            Image(systemName: "chevron.right")
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.text)
                                .frame(width: 37.8, height: 37.8)
                                .hevySolid(palette, in: .circle)
                                .opacity(isToday ? 0.35 : 1)
                        }
                        .buttonStyle(.hevyPress)
                        .disabled(isToday)
                    }

                    // Section header + sort toggle
                    HStack {
                        Text(mode == .freshness && filter != .all ? filter.label : "All Muscles")
                            .font(.system(size: 16.2, weight: .bold))
                            .foregroundStyle(palette.text)
                        Spacer()
                        Button {
                            Haptics.tick()
                            ascending.toggle()
                        } label: {
                            Image(systemName: "arrow.up.arrow.down")
                                .font(.system(size: 12.6, weight: .semibold))
                                .foregroundStyle(palette.accentText)
                                .frame(width: 32.4, height: 32.4)
                                .hevySolid(palette, in: .circle)
                        }
                        .buttonStyle(.hevyPress)
                    }
                    .padding(.top, 3.6)

                    // Muscle list cards
                    VStack(spacing: 9) {
                        ForEach(sorted) { st in
                            let mColor = (mode == .freshness && !cal.calibrated)
                                ? nil
                                : BodyColors.muscleColor(st, mode: mode, maxLoad: maxLoad, accent: palette.accentColor)
                            let barColor: Color = {
                                if mode == .freshness {
                                    return cal.calibrated ? BodyColors.stateColor(st.state, palette: palette) : palette.text3
                                }
                                return palette.accentColor
                            }()
                            let barPct: Int = {
                                switch mode {
                                case .freshness: return st.pct
                                case .volume: return Int(min(100.0, (st.weeklySets / 16.0) * 100.0).rounded())
                                case .load: return maxLoad > 0 ? Int((Double(st.weeklyLoad) / Double(maxLoad) * 100.0).rounded()) : 0
                                }
                            }()

                            Button {
                                Haptics.tap()
                                router.present(.muscle(id: st.id, at: atTimestamp))
                            } label: {
                                HStack(spacing: 10.8) {
                                    MiniBodyThumb(muscle: st.id, color: mColor, model: store.profile.bodyModel, palette: palette)
                                    VStack(alignment: .leading, spacing: 2.7) {
                                        Text(st.name)
                                            .font(.system(size: 15.3, weight: .bold))
                                            .foregroundStyle(palette.text)
                                        Text(subtitle(for: st, calibrated: cal.calibrated))
                                            .font(.system(size: 12.6, weight: .medium))
                                            .foregroundStyle(subtitleColor(for: st, calibrated: cal.calibrated))
                                    }
                                    Spacer()
                                    Bars5View(
                                        pct: barPct,
                                        color: barColor,
                                        isFresh: mode == .freshness && (!cal.calibrated || st.state == .fresh),
                                        palette: palette
                                    )
                                }
                                .hevyCard(palette, cornerRadius: 18, padding: 14)
                            }
                            .buttonStyle(.hevyPress)
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 16)
            }
            .safeAreaInset(edge: .top, spacing: 0) {
                    Text("Body")
                        .font(.system(size: 30.6, weight: .bold))
                        .foregroundStyle(palette.text)
                .hevyHeaderBar(palette)
            }

        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func readinessPillLabel(icon: String, text: String, chevron: Bool) -> some View {
        HStack(spacing: 7.2) {
            Image(systemName: icon)
                .font(.system(size: 14.4, weight: .semibold))
                .foregroundStyle(palette.accentText)
            Text(text)
                .font(.system(size: 12.6, weight: .semibold))
                .foregroundStyle(palette.text)
            if chevron {
                Image(systemName: "chevron.right")
                    .font(.system(size: 10.8, weight: .bold))
                    .foregroundStyle(palette.text3)
            }
        }
        .padding(.horizontal, 16.2)
        .padding(.vertical, 10.8)
        .hevyFloatingGlass(palette, in: .capsule)
        .shadow(color: .black.opacity(palette.isDark ? 0.32 : 0.12), radius: 16, y: 6)
    }

    private var dateBarLabel: String {
        if isToday {
            return "Today, \(UnitFormat.fmtDate(day, style: .dayMonth))"
        }
        if day == StatsEngine.addDays(today, -1) {
            return "Yesterday, \(UnitFormat.fmtDate(day, style: .dayMonth))"
        }
        return UnitFormat.fmtDate(day, style: .shortWithYear)
    }

    private func dotColor(for f: FreshFilter) -> Color {
        switch f {
        case .all: palette.text
        case .recovered: palette.good
        case .fatigued: palette.warn
        case .depleted: palette.bad
        }
    }

    private func subtitle(for st: MuscleStatus, calibrated: Bool) -> String {
        switch mode {
        case .freshness:
            if !calibrated { return "Calibrating" }
            if st.state == .fresh { return "Fresh · 100%" }
            if st.readyInH > 0 { return "\(st.state.label) · \(st.pct)% · ready in \(st.readyInH)h" }
            return "\(st.state.label) · \(st.pct)%"
        case .volume:
            return "\(UnitFormat.fmtNum(st.weeklySets)) effective sets this week"
        case .load:
            return st.weeklyLoad > 0 ? "\(UnitFormat.fmtVolume(Double(st.weeklyLoad), unit: store.weightUnit)) this week" : "No load this week"
        }
    }

    private func subtitleColor(for st: MuscleStatus, calibrated: Bool) -> Color {
        if mode == .freshness && calibrated {
            return BodyColors.stateColor(st.state, palette: palette)
        }
        return palette.text2
    }
}
