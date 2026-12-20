import SwiftUI

public struct SessionsTabView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let palette: AppPalette

    public enum SortMode: String, CaseIterable {
        case recent, duration, volume

        var label: String { rawValue }
        var next: SortMode {
            switch self {
            case .recent: .duration
            case .duration: .volume
            case .volume: .recent
            }
        }
    }

    @State private var sortMode: SortMode = .recent
    @State private var compact: Bool = false
    @State private var filterKey: String = "all"

    private var unit: WeightUnit { store.weightUnit }

    private var filterChips: [(key: String, label: String)] {
        var seen = Set<String>()
        var out: [(String, String)] = [("all", "All")]
        for s in store.sessions.sorted(by: { $0.startedAt > $1.startedAt }) {
            let k = s.routineId ?? s.name
            if !seen.contains(k) {
                seen.insert(k)
                out.append((k, s.name))
            }
        }
        return out
    }

    private var filteredSessions: [Session] {
        let base = store.sessions.filter { s in
            filterKey == "all" || (s.routineId ?? s.name) == filterKey
        }
        switch sortMode {
        case .recent:
            return base.sorted { $0.startedAt > $1.startedAt }
        case .duration:
            return base.sorted {
                max(0, ($0.endedAt ?? $0.startedAt) - $0.startedAt) > max(0, ($1.endedAt ?? $1.startedAt) - $1.startedAt)
            }
        case .volume:
            return base.sorted {
                StatsEngine.summarize([$0]).volume > StatsEngine.summarize([$1]).volume
            }
        }
    }

    private var groupedSessions: [(title: String, items: [Session])] {
        let list = filteredSessions
        guard !list.isEmpty else { return [] }
        if sortMode != .recent {
            return [(sortMode == .duration ? "Duration" : "Volume", list)]
        }
        var order: [String] = []
        var buckets: [String: [Session]] = [:]
        for s in list {
            let key = UnitFormat.fmtDate(s.startedAt, style: .monthYear)
            if buckets[key] == nil { order.append(key) }
            buckets[key, default: []].append(s)
        }
        return order.map { ($0, buckets[$0] ?? []) }
    }

    public var body: some View {
        let now = UnitFormat.nowMs()
        let weekStart = StatsEngine.startOfWeek(now)
        let weekSessions = store.sessions.filter { $0.startedAt >= weekStart }
        let weekSum = StatsEngine.summarize(weekSessions)

        ZStack {
            BackdropBackgroundView(palette: palette)

            List {
                // Header
                Section {

                    // Filter chips & weekly summary when sessions exist
                    if !store.sessions.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 7.2) {
                                ForEach(filterChips, id: \.key) { chip in
                                    let on = filterKey == chip.key
                                    Button {
                                        Haptics.tick()
                                        filterKey = chip.key
                                    } label: {
                                        Text(chip.label)
                                            .font(.system(size: 12.6, weight: .semibold))
                                            .foregroundStyle(on ? palette.onAccent : palette.text)
                                            .padding(.horizontal, 12.6)
                                            .padding(.vertical, 7.2)
                                            .background(Capsule().fill(on ? palette.accentColor : palette.surface))
                                    }
                                    .buttonStyle(.hevyPress)
                                }
                            }
                            .padding(.horizontal, 16)
                        }
                        .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 8, trailing: 0))
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)

                        // This week 3-col summary card (matching screenshot 04-sessions.png)
                        VStack(alignment: .leading, spacing: 9) {
                            HStack(spacing: 10.8) {
                                VStack(alignment: .leading, spacing: 3.6) {
                                    Text("Workouts")
                                        .font(.system(size: 11.7, weight: .semibold))
                                        .foregroundStyle(TileColor.red)
                                    Text("\(weekSessions.count)")
                                        .font(.system(size: 21.6, weight: .bold).monospacedDigit())
                                        .foregroundStyle(palette.text)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)

                                VStack(alignment: .leading, spacing: 3.6) {
                                    Text("Time")
                                        .font(.system(size: 11.7, weight: .semibold))
                                        .foregroundStyle(TileColor.green)
                                    Text(weekSum.durationMs > 0 ? UnitFormat.fmtDuration(weekSum.durationMs) : "0m")
                                        .font(.system(size: 21.6, weight: .bold).monospacedDigit())
                                        .foregroundStyle(palette.text)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)

                                VStack(alignment: .leading, spacing: 3.6) {
                                    Text("Volume")
                                        .font(.system(size: 11.7, weight: .semibold))
                                        .foregroundStyle(TileColor.blue)
                                    Text(UnitFormat.fmtVolume(Double(weekSum.volume), unit: unit))
                                        .font(.system(size: 19.8, weight: .bold).monospacedDigit())
                                        .foregroundStyle(palette.text)
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.75)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            Text("This week")
                                .font(.system(size: 11.7))
                                .foregroundStyle(palette.text2)
                        }
                        .hevyCard(palette)
                        .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 8, trailing: 16))
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                    }
                }

                if store.sessions.isEmpty {
                    Section {
                        EmptySessionsView(
                            title: "No Sessions",
                            subtitle: "Start a session to track the duration of your training.",
                            palette: palette
                        )
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                    }
                } else {
                    ForEach(groupedSessions, id: \.title) { group in
                        Section {
                            ForEach(group.items) { session in
                                Button {
                                    Haptics.tap()
                                    router.push(.session(id: session.id))
                                } label: {
                                    if compact {
                                        compactSessionRow(session)
                                    } else {
                                        fullSessionCard(session)
                                    }
                                }
                                .buttonStyle(.hevyPress)
                                .listRowInsets(EdgeInsets(top: 5, leading: 16, bottom: 5, trailing: 16))
                                .listRowBackground(Color.clear)
                                .listRowSeparator(.hidden)
                                .swipeActions(edge: .leading, allowsFullSwipe: true) {
                                    Button {
                                        Haptics.tap()
                                        router.present(.share(.session(id: session.id)))
                                    } label: {
                                        Label("Share", systemImage: "square.and.arrow.up")
                                    }
                                    .tint(TileColor.blue)
                                }
                                .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                    Button(role: .destructive) {
                                        Haptics.tap()
                                        store.deleteSession(session.id)
                                        store.showToast("Session deleted", actionLabel: "Undo") {
                                            store.restoreSession(session)
                                        }
                                    } label: {
                                        Label("Delete", systemImage: "trash.fill")
                                    }
                                }
                            }
                        } header: {
                            HStack {
                                Text(group.title)
                                    .font(.system(size: 13.5, weight: .semibold))
                                    .foregroundStyle(palette.text2)
                                    .textCase(nil)
                                Spacer()
                                Text("\(group.items.count)")
                                    .font(.system(size: 12.6, weight: .semibold).monospacedDigit())
                                    .foregroundStyle(palette.text2)
                            }
                            .padding(.vertical, 6)
                            .padding(.horizontal, 16)
                            .frame(maxWidth: .infinity)
                            .background(.ultraThinMaterial)
                            .environment(\.colorScheme, palette.isDark ? .dark : .light)
                            .listRowInsets(EdgeInsets())
                        }
                    }
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .contentMargins(.bottom, 16, for: .scrollContent)
            .safeAreaInset(edge: .top, spacing: 0) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 1.8) {
                            Text("Sessions")
                                .font(.system(size: 30.6, weight: .bold))
                                .foregroundStyle(palette.text)
                            Text("Sorted by \(sortMode.label)")
                                .font(.system(size: 12.6))
                                .foregroundStyle(palette.text2)
                        }
                        Spacer()
                        GlassEffectContainer(spacing: 7.2) {
                            HStack(spacing: 7.2) {
                                Button {
                                    Haptics.tap()
                                    sortMode = sortMode.next
                                } label: {
                                    Image(systemName: "arrow.up.arrow.down")
                                        .font(.system(size: 14.4, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                        .frame(width: 36, height: 36)
                                        .hevySolid(palette, in: .circle)
                                }
                                .buttonStyle(.hevyPress)

                                Button {
                                    Haptics.tap()
                                    withAnimation(.spring(duration: 0.25)) { compact.toggle() }
                                } label: {
                                    Image(systemName: compact ? "rectangle.grid.1x2" : "list.bullet")
                                        .font(.system(size: 14.4, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                        .frame(width: 36, height: 36)
                                        .hevySolid(palette, in: .circle)
                                }
                                .buttonStyle(.hevyPress)

                                if store.active == nil {
                                    Button {
                                        Haptics.tap()
                                        router.present(.startSession)
                                    } label: {
                                        Image(systemName: "plus")
                                            .font(.system(size: 15.3, weight: .bold))
                                            .foregroundStyle(palette.onAccent)
                                            .frame(width: 36, height: 36)
                                            .background(Circle().fill(palette.accentColor))
                                    }
                                    .buttonStyle(.hevyPress)
                                    .accessibilityLabel("Log a session")
                                }
                            }
                        }
                    }
                .hevyHeaderBar(palette)
            }

        }
        .toolbar(.hidden, for: .navigationBar)
        .onChange(of: filterChips.map(\.key)) { _, keys in
            if !keys.contains(filterKey) { filterKey = "all" }
        }
    }

    private func routineDotColor(for s: Session) -> Color {
        if let rid = s.routineId, let r = store.routines.first(where: { $0.id == rid }) {
            return r.color.color
        }
        return palette.accentColor
    }

    private func fullSessionCard(_ s: Session) -> some View {
        let sum = StatsEngine.summarize([s])
        let prs = StatsEngine.sessionPRs(s, all: store.sessions).count
        let exs = s.exercises.filter { $0.sets.contains(where: \.done) }

        return VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 7.2) {
                Circle()
                    .fill(routineDotColor(for: s))
                    .frame(width: 8.1, height: 8.1)
                Text(s.name)
                    .font(.system(size: 17.1, weight: .bold))
                    .foregroundStyle(palette.text)
                    .lineLimit(1)
                Spacer()
                Text(UnitFormat.fmtTime(s.startedAt))
                    .font(.system(size: 11.7))
                    .foregroundStyle(palette.text2)
            }

            HStack(spacing: 12.6) {
                if sum.durationMs > 0 {
                    Label(UnitFormat.fmtDuration(sum.durationMs), systemImage: "clock")
                        .foregroundStyle(TileColor.green)
                }
                if sum.volume > 0 {
                    Label(UnitFormat.fmtVolume(Double(sum.volume), unit: unit), systemImage: "scalemass")
                        .foregroundStyle(TileColor.blue)
                }
                Label(UnitFormat.plural(sum.sets, "set"), systemImage: "dumbbell")
                    .foregroundStyle(TileColor.red)
                if prs > 0 {
                    Label("\(prs) PR", systemImage: "trophy.fill")
                        .foregroundStyle(palette.gold)
                }
            }
            .font(.system(size: 11.7, weight: .medium).monospacedDigit())

            if !exs.isEmpty {
                VStack(alignment: .leading, spacing: 2.7) {
                    ForEach(exs.prefix(4)) { ex in
                        let done = ex.sets.filter(\.done).count
                        let exName = store.exerciseMap[ex.exerciseId]?.name ?? ex.exerciseId
                        Text("\(done) × \(exName)")
                            .font(.system(size: 12.6))
                            .foregroundStyle(palette.text2)
                            .lineLimit(1)
                    }
                    if exs.count > 4 {
                        Text("+\(exs.count - 4) more")
                            .font(.system(size: 11.7, weight: .medium))
                            .foregroundStyle(palette.text3)
                    }
                }
                .padding(.top, 1.8)
            }
        }
        .hevyCard(palette)
    }

    private func compactSessionRow(_ s: Session) -> some View {
        let sum = StatsEngine.summarize([s])
        return HStack(spacing: 10.8) {
            Circle()
                .fill(routineDotColor(for: s))
                .frame(width: 7.2, height: 7.2)
            VStack(alignment: .leading, spacing: 1.8) {
                Text(s.name)
                    .font(.system(size: 14.4, weight: .semibold))
                    .foregroundStyle(palette.text)
                Text(UnitFormat.fmtDate(s.startedAt, style: .short))
                    .font(.system(size: 11.7))
                    .foregroundStyle(palette.text2)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 1.8) {
                Text(sum.durationMs > 0 ? UnitFormat.fmtDuration(sum.durationMs) : "\(sum.sets) sets")
                    .font(.system(size: 12.6, weight: .semibold).monospacedDigit())
                    .foregroundStyle(palette.text)
                if sum.volume > 0 {
                    Text(UnitFormat.fmtVolume(Double(sum.volume), unit: unit))
                        .font(.system(size: 10.8).monospacedDigit())
                        .foregroundStyle(palette.text2)
                }
            }
        }
        .hevyCard(palette, cornerRadius: 14.4, padding: 14)
    }
}
