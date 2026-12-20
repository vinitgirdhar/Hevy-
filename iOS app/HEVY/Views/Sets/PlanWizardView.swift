import SwiftUI

public struct PlanWizardView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    @State private var input = PlanInput()
    @State private var prefix: String = ""
    @State private var showVolumeBreakdown: Bool = false
    @State private var initialized: Bool = false

    private let dayColors: [RoutineColor] = [.yellow, .blue, .green, .red, .purple, .orange]

    public var body: some View {
        let availablePrograms = PlanBuilder.programsFor(days: input.days)
        let rec = PlanBuilder.recommendedProgram(days: input.days, experience: input.experience)
        let plan = PlanBuilder.buildPlan(input, library: store.exerciseMap)
        let totalSets = plan.days.reduce(0) { $0 + $1.items.reduce(0) { $0 + $1.sets } }
        let totalMin = plan.days.reduce(0) { $0 + $1.minutes }

        NavigationStack {
            ZStack(alignment: .bottom) {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(alignment: .leading, spacing: 16.2) {
                        // Settings pickers card
                        VStack(spacing: 0) {
                            pickerRow("Days per week") {
                                Picker("", selection: $input.days) {
                                    ForEach(2...6, id: \.self) { d in
                                        Text("\(d) days").tag(d)
                                    }
                                }
                                .onChange(of: input.days) { _, _ in
                                    Haptics.tap()
                                    input.program = nil
                                    input.swaps = [:]
                                }
                            }
                            Divider().overlay(palette.sep)

                            pickerRow("Goal") {
                                Picker("", selection: $input.goal) {
                                    Text("Build muscle").tag(TrainingGoal.muscle)
                                    Text("Strength").tag(TrainingGoal.strength)
                                    Text("General fitness").tag(TrainingGoal.general)
                                }
                                .onChange(of: input.goal) { _, _ in Haptics.tap() }
                            }
                            Divider().overlay(palette.sep)

                            pickerRow("Experience") {
                                Picker("", selection: $input.experience) {
                                    Text("Beginner").tag(ExperienceLevel.beginner)
                                    Text("Intermediate").tag(ExperienceLevel.intermediate)
                                    Text("Advanced").tag(ExperienceLevel.advanced)
                                }
                                .onChange(of: input.experience) { _, _ in
                                    Haptics.tap()
                                    input.program = nil
                                }
                            }
                            Divider().overlay(palette.sep)

                            pickerRow("Equipment") {
                                Picker("", selection: $input.gear) {
                                    ForEach(PlanGear.allCases) { g in
                                        Text(g.label).tag(g)
                                    }
                                }
                                .onChange(of: input.gear) { _, _ in
                                    Haptics.tap()
                                    input.swaps = [:]
                                }
                            }
                            Divider().overlay(palette.sep)

                            pickerRow("Session length") {
                                Picker("", selection: $input.minutes) {
                                    ForEach([30, 45, 60, 75, 90], id: \.self) { m in
                                        Text("\(m) min").tag(m)
                                    }
                                }
                                .onChange(of: input.minutes) { _, _ in Haptics.tap() }
                            }
                            Divider().overlay(palette.sep)

                            pickerRow("Priority muscle") {
                                Picker("", selection: $input.focus) {
                                    Text("None").tag(Optional<PlanFocus>.none)
                                    ForEach(PlanFocus.allCases) { f in
                                        Text(f.label).tag(Optional(f))
                                    }
                                }
                                .onChange(of: input.focus) { _, _ in Haptics.tap() }
                            }
                            Divider().overlay(palette.sep)

                            pickerRow("Program") {
                                Picker("", selection: Binding(
                                    get: { input.program ?? rec.id },
                                    set: { newVal in
                                        Haptics.tap()
                                        input.program = newVal
                                        input.swaps = [:]
                                    }
                                )) {
                                    ForEach(availablePrograms) { p in
                                        Text(p.id == rec.id ? "\(p.name) ★" : p.name).tag(p.id)
                                    }
                                }
                            }
                        }
                        .hevyGroup(palette)

                        Text(plan.program.blurb)
                            .font(.system(size: 12.6))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 3.6)

                        // Your week section
                        HStack {
                            Text("Your week")
                                .font(.system(size: 14.4, weight: .bold))
                                .foregroundStyle(palette.text)
                            Spacer()
                            Text("\(totalSets) sets · ~\(totalMin) min")
                                .font(.system(size: 11.7, weight: .medium))
                                .foregroundStyle(palette.text2)
                        }
                        .padding(.horizontal, 3.6)

                        ForEach(Array(plan.days.enumerated()), id: \.offset) { di, day in
                            let badgeColor = dayColors[di % dayColors.count].color
                            VStack(alignment: .leading, spacing: 9) {
                                HStack(spacing: 9) {
                                    Text("\(di + 1)")
                                        .font(.system(size: 11.7, weight: .heavy).monospacedDigit())
                                        .foregroundStyle(ThemeEngine.inkOn(dayColors[di % dayColors.count].hex))
                                        .frame(width: 21.6, height: 21.6)
                                        .background(Circle().fill(badgeColor))
                                    Text(day.name)
                                        .font(.system(size: 15.3, weight: .bold))
                                        .foregroundStyle(palette.text)
                                    Spacer()
                                    Text("~\(day.minutes) min")
                                        .font(.system(size: 11.7, weight: .medium))
                                        .foregroundStyle(palette.text2)
                                }

                                VStack(spacing: 0) {
                                    ForEach(Array(day.items.enumerated()), id: \.element.id) { idx, item in
                                        let exName = store.exerciseMap[item.exerciseId]?.name ?? item.exerciseId
                                        Button {
                                            guard item.alternatives >= 2 else { return }
                                            Haptics.tap()
                                            input.swaps[item.key, default: 0] += 1
                                        } label: {
                                            HStack {
                                                Text(exName)
                                                    .font(.system(size: 13.5, weight: item.main ? .semibold : .regular))
                                                    .foregroundStyle(palette.text)
                                                Spacer()
                                                Text("\(item.sets) × \(item.reps)")
                                                    .font(.system(size: 12.6, weight: .semibold).monospacedDigit())
                                                    .foregroundStyle(palette.text2)
                                                if item.alternatives >= 2 {
                                                    Image(systemName: "arrow.triangle.2.circlepath")
                                                        .font(.system(size: 10.8, weight: .semibold))
                                                        .foregroundStyle(palette.accentText)
                                                }
                                            }
                                            .padding(.vertical, 8.1)
                                        }
                                        .buttonStyle(.hevyPress)
                                        .disabled(item.alternatives < 2)

                                        if idx < day.items.count - 1 {
                                            Divider().overlay(palette.sep)
                                        }
                                    }
                                }
                            }
                            .hevyCard(palette)
                        }

                        Text("Tap an exercise to swap it")
                            .font(.system(size: 11.7))
                            .foregroundStyle(palette.text2)
                            .frame(maxWidth: .infinity, alignment: .center)

                        // Weekly sets per muscle accordion
                        VStack(alignment: .leading, spacing: 10.8) {
                            Button {
                                Haptics.tap()
                                withAnimation(.spring(duration: 0.3)) {
                                    showVolumeBreakdown.toggle()
                                }
                            } label: {
                                HStack {
                                    Text("Weekly sets per muscle")
                                        .font(.system(size: 13.5, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                    Spacer()
                                    Image(systemName: showVolumeBreakdown ? "chevron.up" : "chevron.down")
                                        .font(.system(size: 10.8, weight: .bold))
                                        .foregroundStyle(palette.text3)
                                }
                            }
                            .buttonStyle(.hevyPress)

                            if showVolumeBreakdown {
                                VStack(spacing: 9) {
                                    ForEach(MuscleCatalog.orderedIds) { m in
                                        let sets = plan.weeklySets[m] ?? 0
                                        if sets > 0 {
                                            let barColor: Color = sets >= 10 && sets <= 20 ? palette.good : (sets < 10 ? palette.warn : palette.bad)
                                            VStack(alignment: .leading, spacing: 3.6) {
                                                HStack {
                                                    Text(MuscleCatalog.profile(m).name)
                                                        .font(.system(size: 11.7, weight: .medium))
                                                        .foregroundStyle(palette.text)
                                                    Spacer()
                                                    Text("\(UnitFormat.fmtNum(sets)) sets")
                                                        .font(.system(size: 11.7, weight: .semibold).monospacedDigit())
                                                        .foregroundStyle(barColor)
                                                }
                                                GeometryReader { geo in
                                                    ZStack(alignment: .leading) {
                                                        Capsule().fill(palette.surface3)
                                                        Capsule()
                                                            .fill(barColor)
                                                            .frame(width: min(geo.size.width, geo.size.width * CGFloat(sets / 22.0)))
                                                    }
                                                }
                                                .frame(height: 5.4)
                                            }
                                        }
                                    }
                                    Text("Target 10–20 sets a week. Secondary muscles count half.")
                                        .font(.system(size: 10.8))
                                        .foregroundStyle(palette.text2)
                                        .padding(.top, 3.6)
                                }
                            }
                        }
                        .hevyCard(palette)

                        // Optional name prefix
                        VStack(alignment: .leading, spacing: 7.2) {
                            Text("Name prefix (optional)")
                                .font(.system(size: 12.6, weight: .semibold))
                                .foregroundStyle(palette.text2)
                            TextField("e.g. Summer Block", text: $prefix)
                                .font(.system(size: 14.4))
                                .foregroundStyle(palette.text)
                                .padding(10.8)
                                .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(palette.surface2))
                                .onChange(of: prefix) { _, v in
                                    if v.count > 24 { prefix = String(v.prefix(24)) }
                                }
                        }
                        .hevyCard(palette)
                    }
                    .padding(16)
                    .padding(.bottom, 82.8)
                }

                // Pinned bottom CTA
                VStack {
                    AccentPillButton(title: "Create \(plan.days.count) Workouts", palette: palette) {
                        let built = PlanBuilder.planToRoutines(plan, prefix: prefix.trimmingCharacters(in: .whitespacesAndNewlines))
                        store.addRoutines(built)
                        Haptics.success()
                        store.showToast("\(built.count) workouts added")
                        dismiss()
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10.8)
                }
                .background(
                    LinearGradient(colors: [palette.bg.opacity(0), palette.bg.opacity(0.92), palette.bg], startPoint: .top, endPoint: .bottom)
                        .ignoresSafeArea()
                )
            }
            .navigationTitle("Custom Plan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
            .onAppear {
                guard !initialized else { return }
                initialized = true
                input.days = min(6, max(2, store.profile.weeklyGoal))
                input.goal = store.profile.goal ?? .muscle
                input.experience = store.profile.experience ?? .intermediate
            }
        }
    }

    private func pickerRow<Content: View>(_ label: String, @ViewBuilder content: () -> Content) -> some View {
        HStack {
            Text(label)
                .font(.system(size: 14.4, weight: .medium))
                .foregroundStyle(palette.text)
            Spacer()
            content()
                .tint(palette.accentText)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 9)
    }
}
