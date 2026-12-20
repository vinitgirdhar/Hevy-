import SwiftUI

// MARK: - Sparkline

public struct SparklineView: View {
    public let points: [Double]
    public let accent: Color
    public let surface: Color
    public var height: CGFloat = 64
    public var fit: Bool = false

    public var body: some View {
        Canvas { ctx, size in
            guard points.count >= 2 else { return }
            let minV = fit ? (points.min() ?? 0) : 0
            let maxV = max(points.max() ?? 1, minV + 0.001)
            let padY: CGFloat = 8
            let usableH = max(1, size.height - padY * 2)
            let stepX = (size.width - 10) / CGFloat(points.count - 1)

            var pts: [CGPoint] = []
            for (i, v) in points.enumerated() {
                let x = 4 + CGFloat(i) * stepX
                let frac = (v - minV) / (maxV - minV)
                let y = padY + usableH * CGFloat(1.0 - frac)
                pts.append(CGPoint(x: x, y: y))
            }

            var area = Path()
            area.move(to: CGPoint(x: pts[0].x, y: size.height))
            for p in pts { area.addLine(to: p) }
            area.addLine(to: CGPoint(x: pts.last!.x, y: size.height))
            area.closeSubpath()
            ctx.fill(area, with: .color(accent.opacity(0.16)))

            var line = Path()
            line.move(to: pts[0])
            for p in pts.dropFirst() { line.addLine(to: p) }
            ctx.stroke(line, with: .color(accent), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))

            if let last = pts.last {
                let dot = Path(ellipseIn: CGRect(x: last.x - 4.5, y: last.y - 4.5, width: 9, height: 9))
                ctx.fill(dot, with: .color(accent))
                ctx.stroke(dot, with: .color(surface), lineWidth: 2)
            }
        }
        .frame(height: height)
    }
}

// MARK: - Bar Chart

public struct SimpleBarChartView: View {
    public let data: [(label: String, value: Double)]
    public let palette: AppPalette
    public var height: CGFloat = 156

    public var body: some View {
        let maxVal = max(1.0, data.map(\.value).max() ?? 1.0)
        HStack(alignment: .bottom, spacing: 5.4) {
            ForEach(Array(data.enumerated()), id: \.offset) { idx, item in
                let isLast = idx == data.count - 1
                let h = max(3, CGFloat(item.value / maxVal) * (height - 24))
                VStack(spacing: 5.4) {
                    Spacer(minLength: 0)
                    UnevenRoundedRectangle(
                        topLeadingRadius: 6,
                        bottomLeadingRadius: 3,
                        bottomTrailingRadius: 3,
                        topTrailingRadius: 6
                    )
                    .fill(isLast ? palette.accentColor : palette.surface3)
                    .frame(height: h)
                    Text(item.label)
                        .font(.system(size: 9.5, weight: .medium))
                        .foregroundStyle(isLast ? palette.text : palette.text3)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .frame(height: height)
    }
}

// MARK: - Interactive Scrubbable Progress Chart

public struct ProgressChartView: View {
    public let points: [ProgressPoint]
    public let palette: AppPalette
    public let unitLabel: String
    public let onScrub: (ProgressPoint?) -> Void

    @State private var activeIdx: Int? = nil

    private func niceTicks(minV: Double, maxV: Double) -> [Double] {
        let span = max(1, maxV - minV)
        let rawStep = span / 2.0
        let mag = pow(10.0, floor(log10(rawStep)))
        let norm = rawStep / mag
        let mult: Double = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
        let step = mult * mag
        let lo = floor(minV / step) * step
        let hi = ceil(maxV / step) * step
        return [lo, (lo + hi) / 2.0, hi]
    }

    public var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let padL: CGFloat = 42
            let padR: CGFloat = 12
            let padT: CGFloat = 12
            let padB: CGFloat = 24
            let plotW = max(1, w - padL - padR)
            let plotH = max(1, h - padT - padB)

            let rawMin = points.map(\.v).min() ?? 0
            let rawMax = points.map(\.v).max() ?? 1
            let span = max(1, rawMax - rawMin)
            let lo = max(0, rawMin - span * 0.15)
            let hi = rawMax + span * 0.15
            let ticks = niceTicks(minV: lo, maxV: hi)
            let yMin = ticks.first ?? lo
            let yMax = max(ticks.last ?? hi, yMin + 1)

            let minT = points.first?.t ?? 0
            let maxT = max(points.last?.t ?? 1, minT + 1)

            let xPos: (Double) -> CGFloat = { t in
                guard points.count > 1 else { return padL + plotW / 2 }
                return padL + CGFloat((t - minT) / (maxT - minT)) * plotW
            }
            let yPos: (Double) -> CGFloat = { v in
                padT + CGFloat(1.0 - (v - yMin) / (yMax - yMin)) * plotH
            }

            let coords = points.map { CGPoint(x: xPos($0.t), y: yPos($0.v)) }

            Canvas { ctx, _ in
                // Horizontal Y gridlines & labels
                for tick in ticks {
                    let y = yPos(tick)
                    var grid = Path()
                    grid.move(to: CGPoint(x: padL, y: y))
                    grid.addLine(to: CGPoint(x: w - padR, y: y))
                    ctx.stroke(grid, with: .color(palette.sep), lineWidth: 0.75)

                    let label = Text(UnitFormat.fmtNum(tick, maxFractionDigits: 0))
                        .font(.system(size: 9.5, weight: .medium).monospacedDigit())
                        .foregroundStyle(palette.text3)
                    ctx.draw(label, at: CGPoint(x: padL - 6, y: y), anchor: .trailing)
                }

                // X axis dates (first, middle, last)
                if !points.isEmpty {
                    let idxs: [Int] = points.count == 1 ? [0] : [0, points.count / 2, points.count - 1]
                    for (k, i) in idxs.enumerated() {
                        let pt = points[i]
                        let txt = Text(UnitFormat.fmtDate(pt.t, style: .dayMonth))
                            .font(.system(size: 9.5, weight: .medium))
                            .foregroundStyle(palette.text3)
                        let anchor: UnitPoint = idxs.count == 1 ? .center : (k == 0 ? .leading : (k == idxs.count - 1 ? .trailing : .center))
                        ctx.draw(txt, at: CGPoint(x: xPos(pt.t), y: h - 8), anchor: anchor)
                    }
                }

                guard !coords.isEmpty else { return }

                // Area gradient
                if coords.count >= 2 {
                    var area = Path()
                    area.move(to: CGPoint(x: coords[0].x, y: padT + plotH))
                    for p in coords { area.addLine(to: p) }
                    area.addLine(to: CGPoint(x: coords.last!.x, y: padT + plotH))
                    area.closeSubpath()
                    ctx.fill(
                        area,
                        with: .linearGradient(
                            Gradient(colors: [palette.accentColor.opacity(0.28), palette.accentColor.opacity(0)]),
                            startPoint: CGPoint(x: 0, y: padT),
                            endPoint: CGPoint(x: 0, y: padT + plotH)
                        )
                    )

                    var line = Path()
                    line.move(to: coords[0])
                    for p in coords.dropFirst() { line.addLine(to: p) }
                    ctx.stroke(line, with: .color(palette.accentColor), style: StrokeStyle(lineWidth: 2.6, lineCap: .round, lineJoin: .round))
                }

                // Small point dots if <= 40
                if coords.count <= 40 {
                    for p in coords {
                        let dot = Path(ellipseIn: CGRect(x: p.x - 2.6, y: p.y - 2.6, width: 5.2, height: 5.2))
                        ctx.fill(dot, with: .color(palette.surfaceSolid))
                        ctx.stroke(dot, with: .color(palette.accentColor), lineWidth: 1.8)
                    }
                }

                // Scrubbed or resting hot dot
                let hotIndex = activeIdx ?? (coords.count - 1)
                let hotPt = coords[hotIndex]
                if activeIdx != nil {
                    var guide = Path()
                    guide.move(to: CGPoint(x: hotPt.x, y: padT))
                    guide.addLine(to: CGPoint(x: hotPt.x, y: padT + plotH))
                    ctx.stroke(guide, with: .color(palette.accentColor.opacity(0.65)), style: StrokeStyle(lineWidth: 1.2, dash: [3, 3]))
                }
                let r: CGFloat = activeIdx != nil ? 6 : 5
                let hotDot = Path(ellipseIn: CGRect(x: hotPt.x - r, y: hotPt.y - r, width: r * 2, height: r * 2))
                ctx.fill(hotDot, with: .color(palette.accentColor))
                ctx.stroke(hotDot, with: .color(palette.surfaceSolid), lineWidth: 2)
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { val in
                        guard !coords.isEmpty else { return }
                        var bestI = 0
                        var bestDist = CGFloat.infinity
                        for (i, c) in coords.enumerated() {
                            let d = abs(c.x - val.location.x)
                            if d < bestDist {
                                bestDist = d
                                bestI = i
                            }
                        }
                        if activeIdx != bestI {
                            activeIdx = bestI
                            Haptics.tick()
                            onScrub(points[bestI])
                        }
                    }
                    .onEnded { _ in
                        activeIdx = nil
                        onScrub(nil)
                    }
            )
        }
        .frame(height: 156.6)
    }
}

// MARK: - Exercise Progress Card (Metric Picker + Range Pills + Scrub Chart)

public struct ExerciseProgressCardView: View {
    public let days: [DayGroup]
    public let unit: WeightUnit
    public let palette: AppPalette

    @State private var metric: ProgressMetric = .e1rm
    @State private var range: ProgressRange = .m3
    @State private var scrubbed: ProgressPoint? = nil

    private var available: [ProgressMetric] {
        ProgressEngine.availableMetrics(days: days)
    }

    private var effectiveMetric: ProgressMetric {
        if available.contains(metric) { return metric }
        return available.first ?? .e1rm
    }

    private func formatValue(_ v: Double, for m: ProgressMetric) -> String {
        switch m.kind {
        case .weight: return UnitFormat.fmtWeight(v, unit: unit)
        case .volume: return UnitFormat.fmtVolume(v, unit: unit)
        case .count: return "\(Int(v.rounded())) reps"
        }
    }

    public var body: some View {
        let now = UnitFormat.nowMs()
        let rawPoints = ProgressEngine.progressSeries(days: days, metric: effectiveMetric, range: range, now: now)
        let points = rawPoints.isEmpty ? ProgressEngine.progressSeries(days: days, metric: effectiveMetric, range: .all, now: now) : rawPoints
        let currentPt = scrubbed ?? points.last
        let firstVal = points.first?.v ?? 0
        let lastVal = points.last?.v ?? 0
        let deltaPct: Int? = points.count >= 2 && firstVal > 0 ? Int((((lastVal - firstVal) / firstVal) * 100.0).rounded()) : nil

        VStack(alignment: .leading, spacing: 12.6) {
            HStack {
                Menu {
                    ForEach(available) { m in
                        Button {
                            Haptics.tap()
                            metric = m
                            scrubbed = nil
                        } label: {
                            if m == effectiveMetric {
                                Label(m.label, systemImage: "checkmark")
                            } else {
                                Text(m.label)
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 5.4) {
                        Text(effectiveMetric.label)
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.text)
                        Image(systemName: "chevron.up.chevron.down")
                            .font(.system(size: 9.9, weight: .bold))
                            .foregroundStyle(palette.text2)
                    }
                    .padding(.horizontal, 10.8)
                    .padding(.vertical, 6.3)
                    .glassEffect(.regular.interactive(), in: .capsule)
                }
                Spacer()
                HStack(spacing: 3.6) {
                    ForEach(ProgressRange.allCases) { r in
                        Button {
                            Haptics.tick()
                            range = r
                            scrubbed = nil
                        } label: {
                            Text(r.label)
                                .font(.system(size: 10.8, weight: .semibold))
                                .foregroundStyle(range == r ? palette.onAccent : palette.text2)
                                .padding(.horizontal, 8.1)
                                .padding(.vertical, 4.5)
                                .background(Capsule().fill(range == r ? palette.accentColor : palette.surface2))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if let pt = currentPt {
                VStack(alignment: .leading, spacing: 3.6) {
                    Text(formatValue(pt.v, for: effectiveMetric))
                        .font(.system(size: 28.8, weight: .bold).monospacedDigit())
                        .foregroundStyle(palette.text)
                    HStack(spacing: 7.2) {
                        Text(UnitFormat.fmtDate(pt.t, style: .shortWithYear))
                            .font(.system(size: 11.7, weight: .medium))
                            .foregroundStyle(palette.text2)
                        if scrubbed == nil, let dp = deltaPct {
                            Text(dp == 0 ? "0%" : (dp > 0 ? "+\(dp)%" : "\(dp)%"))
                                .font(.system(size: 10.8, weight: .bold).monospacedDigit())
                                .foregroundStyle(dp > 0 ? palette.good : palette.text2)
                                .padding(.horizontal, 6.3)
                                .padding(.vertical, 1.8)
                                .background(Capsule().fill((dp > 0 ? palette.good : palette.text3).opacity(0.16)))
                        }
                    }
                }

                ProgressChartView(points: points, palette: palette, unitLabel: unit.rawValue) { p in
                    scrubbed = p
                }
            } else {
                Text("Log working sets to see your progress curve.")
                    .font(.system(size: 13.5))
                    .foregroundStyle(palette.text2)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.vertical, 32.4)
            }
        }
        .hevyCard(palette)
    }
}

// MARK: - Recovery Ring Gauge (200pt)

public struct RecoveryRingView: View {
    public let pct: Int
    public let color: Color
    public let centerTitle: String
    public let centerSub: String
    public let palette: AppPalette
    public var size: CGFloat = 190

    public var body: some View {
        ZStack {
            Circle()
                .stroke(palette.surface3, lineWidth: 16)
            Circle()
                .trim(from: 0, to: CGFloat(max(0, min(100, pct))) / 100.0)
                .stroke(color, style: StrokeStyle(lineWidth: 16, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .shadow(color: palette.finish == .vivid ? color.opacity(0.35) : .clear, radius: 10)
            VStack(spacing: 3.6) {
                Text(centerTitle)
                    .font(.system(size: 39.6, weight: .heavy).monospacedDigit())
                    .foregroundStyle(palette.text)
                Text(centerSub)
                    .font(.system(size: 12.6, weight: .semibold))
                    .foregroundStyle(color)
            }
        }
        .frame(width: size, height: size)
    }
}

// MARK: - Recovery Curve (-72h past solid -> +72h forecast dashed)

public struct RecoveryCurveView: View {
    public let muscleId: MuscleId
    public let sessions: [Session]
    public let exercises: [String: Exercise]
    public let at: Double
    public let profile: RecoveryProfile
    public let palette: AppPalette

    public var body: some View {
        let hours: [Double] = stride(from: -72.0, through: 72.0, by: 6.0).map { $0 }
        let points: [(h: Double, pct: Double)] = hours.map { h in
            let t = at + h * RecoveryEngine.hourMs
            let statuses = RecoveryEngine.analyzeMuscles(sessions: sessions, exercises: exercises, at: t, profile: profile)
            let pct = Double(statuses.first(where: { $0.id == muscleId })?.pct ?? 100)
            return (h, pct)
        }

        Canvas { ctx, size in
            let padL: CGFloat = 34
            let padR: CGFloat = 10
            let padT: CGFloat = 14
            let padB: CGFloat = 24
            let plotW = max(1, size.width - padL - padR)
            let plotH = max(1, size.height - padT - padB)

            func xFor(_ h: Double) -> CGFloat { padL + CGFloat((h + 72.0) / 144.0) * plotW }
            func yFor(_ pct: Double) -> CGFloat { padT + CGFloat(1.0 - pct / 100.0) * plotH }

            // 80% Ready threshold line
            let readyY = yFor(80)
            var readyPath = Path()
            readyPath.move(to: CGPoint(x: padL, y: readyY))
            readyPath.addLine(to: CGPoint(x: size.width - padR, y: readyY))
            ctx.stroke(readyPath, with: .color(palette.good.opacity(0.45)), style: StrokeStyle(lineWidth: 1, dash: [4, 4]))
            ctx.draw(Text("Ready").font(.system(size: 10, weight: .semibold)).foregroundStyle(palette.good), at: CGPoint(x: padL - 4, y: readyY), anchor: .trailing)

            // "now" vertical line
            let nowX = xFor(0)
            var nowLine = Path()
            nowLine.move(to: CGPoint(x: nowX, y: padT))
            nowLine.addLine(to: CGPoint(x: nowX, y: padT + plotH))
            ctx.stroke(nowLine, with: .color(palette.text3), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))

            // Past curve (solid)
            let past = points.filter { $0.h <= 0 }
            if past.count >= 2 {
                var p = Path()
                p.move(to: CGPoint(x: xFor(past[0].h), y: yFor(past[0].pct)))
                for pt in past.dropFirst() { p.addLine(to: CGPoint(x: xFor(pt.h), y: yFor(pt.pct))) }
                ctx.stroke(p, with: .color(palette.accentColor), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
            }

            // Forecast curve (dashed)
            let future = points.filter { $0.h >= 0 }
            if future.count >= 2 {
                var p = Path()
                p.move(to: CGPoint(x: xFor(future[0].h), y: yFor(future[0].pct)))
                for pt in future.dropFirst() { p.addLine(to: CGPoint(x: xFor(pt.h), y: yFor(pt.pct))) }
                ctx.stroke(p, with: .color(palette.accentColor.opacity(0.7)), style: StrokeStyle(lineWidth: 2.2, lineCap: .round, dash: [5, 5]))
            }

            // Current point dot
            if let nowPt = points.first(where: { $0.h == 0 }) {
                let pt = CGPoint(x: nowX, y: yFor(nowPt.pct))
                let dot = Path(ellipseIn: CGRect(x: pt.x - 5, y: pt.y - 5, width: 10, height: 10))
                ctx.fill(dot, with: .color(BodyColors.freshColor(Int(nowPt.pct))))
                ctx.stroke(dot, with: .color(palette.surfaceSolid), lineWidth: 2)
            }

            // Bottom labels
            for (h, lbl) in [(-72.0, "-3d"), (-24.0, "-1d"), (0.0, "now"), (24.0, "+1d"), (72.0, "+3d")] {
                ctx.draw(Text(lbl).font(.system(size: 10, weight: .medium)).foregroundStyle(h == 0 ? palette.text : palette.text3), at: CGPoint(x: xFor(h), y: size.height - 8))
            }
        }
        .frame(height: 135)
    }
}

// MARK: - Recap Hero (Scrubbable Rhythm Bar Chart)

public struct RecapHeroView: View {
    public let session: Session
    public let recap: WorkoutRecap
    public let exercises: [String: Exercise]
    public let unit: WeightUnit
    public let palette: AppPalette

    @State private var inspectedIdx: Int? = nil

    private struct RhythmBar: Identifiable {
        let id: String
        let exerciseName: String
        let setNum: Int
        let set: SetEntry
        let groupIdx: Int
        let heightFrac: Double
        let isTop: Bool
    }

    private var bars: [RhythmBar] {
        var raw: [(id: String, name: String, num: Int, set: SetEntry, gIdx: Int, score: Double)] = []
        var bestScore = 0.0
        var bestId = ""
        for (gi, ex) in session.exercises.enumerated() {
            let name = exercises[ex.exerciseId]?.name ?? "Exercise"
            let doneSets = ex.sets.filter(\.done)
            for (si, st) in doneSets.enumerated() {
                let score = st.isWarmup ? 0.25 : max(0.3, RecapEngine.setE1rm(st) > 0 ? RecapEngine.setE1rm(st) : Double(max(1, st.reps)))
                if !st.isWarmup && score > bestScore {
                    bestScore = score
                    bestId = st.id
                }
                raw.append((st.id, name, si + 1, st, gi, score))
            }
        }
        let maxS = max(1.0, raw.map(\.score).max() ?? 1.0)
        return raw.map { item in
            RhythmBar(
                id: item.id,
                exerciseName: item.name,
                setNum: item.num,
                set: item.set,
                groupIdx: item.gIdx,
                heightFrac: max(0.18, item.score / maxS),
                isTop: item.id == bestId && bestScore > 0
            )
        }
    }

    public var body: some View {
        let list = bars
        let sum = StatsEngine.summarize([session])

        VStack(alignment: .leading, spacing: 12.6) {
            // Header: total vs inspected bar
            if let idx = inspectedIdx, list.indices.contains(idx) {
                let b = list[idx]
                VStack(alignment: .leading, spacing: 3.6) {
                    HStack(spacing: 5.4) {
                        Text(b.exerciseName)
                            .font(.system(size: 12.6, weight: .bold))
                            .foregroundStyle(palette.accentText)
                            .lineLimit(1)
                        Text(b.set.isWarmup ? "· Warm-up" : (b.isTop ? "· Top set" : "· Set \(b.setNum)"))
                            .font(.system(size: 11.7, weight: .medium))
                            .foregroundStyle(palette.text2)
                    }
                    Text(UnitFormat.fmtSet(b.set, unit: unit))
                        .font(.system(size: 27, weight: .heavy).monospacedDigit())
                        .foregroundStyle(palette.text)
                }
                .frame(height: 54, alignment: .leading)
            } else {
                VStack(alignment: .leading, spacing: 3.6) {
                    HStack(spacing: 7.2) {
                        Text(sum.volume > 0 ? "Total volume" : "Sets completed")
                            .font(.system(size: 11.7, weight: .semibold))
                            .foregroundStyle(palette.text2)
                        DeltaBadgeView(ratio: recap.volume.ratio, palette: palette)
                    }
                    Text(sum.volume > 0 ? UnitFormat.fmtVolume(Double(sum.volume), unit: unit) : "\(sum.sets)")
                        .font(.system(size: 30.6, weight: .heavy).monospacedDigit())
                        .foregroundStyle(palette.text)
                }
                .frame(height: 54, alignment: .leading)
            }

            // Interactive rhythm bars
            if !list.isEmpty {
                GeometryReader { geo in
                    HStack(alignment: .bottom, spacing: list.count > 26 ? 2 : 4) {
                        ForEach(Array(list.enumerated()), id: \.element.id) { i, b in
                            let selected = inspectedIdx == i
                            let dimmed = inspectedIdx != nil && !selected
                            VStack(spacing: 2.7) {
                                if b.isTop {
                                    Circle()
                                        .fill(palette.gold)
                                        .frame(width: 5.4, height: 5.4)
                                }
                                RoundedRectangle(cornerRadius: 3.6, style: .continuous)
                                    .fill(barFill(b))
                                    .frame(height: max(12, CGFloat(b.heightFrac) * 76))
                                    .opacity(dimmed ? 0.28 : 1.0)
                                    .scaleEffect(y: selected ? 1.06 : 1.0, anchor: .bottom)
                            }
                            .frame(maxWidth: .infinity)
                        }
                    }
                    .frame(height: 82.8, alignment: .bottom)
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture(minimumDistance: 0)
                            .onChanged { val in
                                let idx = min(list.count - 1, max(0, Int((val.location.x / max(1, geo.size.width)) * CGFloat(list.count))))
                                if inspectedIdx != idx {
                                    inspectedIdx = idx
                                    Haptics.tick()
                                }
                            }
                            .onEnded { _ in
                                withAnimation(.easeOut(duration: 0.2)) {
                                    inspectedIdx = nil
                                }
                            }
                    )
                }
                .frame(height: 82.8)
            }

            // Footer 3 stats
            HStack {
                statCol(value: "\(sum.sets)", label: "sets")
                Spacer()
                statCol(value: "\(sum.reps)", label: "reps")
                Spacer()
                statCol(value: "\(sum.exercises)", label: "exercises")
            }
            .padding(.top, 3.6)
        }
        .padding(16.2)
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: 21.6, style: .continuous).fill(palette.surface)
                RoundedRectangle(cornerRadius: 21.6, style: .continuous)
                    .fill(
                        RadialGradient(
                            colors: [palette.accentColor.opacity(0.18), .clear],
                            center: .topTrailing,
                            startRadius: 10,
                            endRadius: 220
                        )
                    )
            }
        )
        .overlay(RoundedRectangle(cornerRadius: 21.6, style: .continuous).strokeBorder(palette.sep, lineWidth: 0.5))
    }

    private func barFill(_ b: RhythmBar) -> AnyShapeStyle {
        if b.set.isWarmup { return AnyShapeStyle(palette.surface3) }
        if b.groupIdx.isMultiple(of: 2) {
            return AnyShapeStyle(LinearGradient(colors: [palette.accentColor, palette.accentColor.opacity(0.45)], startPoint: .top, endPoint: .bottom))
        }
        return AnyShapeStyle(LinearGradient(colors: [palette.accentColor.opacity(0.62), palette.accentColor.opacity(0.22)], startPoint: .top, endPoint: .bottom))
    }

    private func statCol(value: String, label: String) -> some View {
        VStack(alignment: .leading, spacing: 1.8) {
            Text(value)
                .font(.system(size: 18, weight: .bold).monospacedDigit())
                .foregroundStyle(palette.text)
            Text(label)
                .font(.system(size: 10.8, weight: .medium))
                .foregroundStyle(palette.text2)
        }
    }
}

public struct DeltaBadgeView: View {
    public let ratio: Double?
    public let palette: AppPalette

    public var body: some View {
        if let ratio {
            let pct = Int(((ratio - 1.0) * 100.0).rounded())
            if pct == 0 {
                Text("Same as last")
                    .font(.system(size: 10.8, weight: .semibold))
                    .foregroundStyle(palette.text2)
            } else {
                Text(pct > 0 ? "↑ \(pct)% vs last" : "↓ \(abs(pct))% vs last")
                    .font(.system(size: 10.8, weight: .bold).monospacedDigit())
                    .foregroundStyle(pct > 0 ? palette.good : palette.warn)
            }
        } else {
            Text("First time")
                .font(.system(size: 10.8, weight: .semibold))
                .foregroundStyle(palette.accentText)
        }
    }
}
