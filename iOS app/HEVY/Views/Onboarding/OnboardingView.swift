import SwiftUI

public struct OnboardingView: View {
    @Environment(AppStore.self) private var store
    public let palette: AppPalette

    private enum Step: Int, CaseIterable {
        case welcome, name, body, goal, style
    }

    @State private var step: Step = .welcome
    @State private var name: String = ""
    @State private var ageStr: String = ""
    @State private var heightUnit: HeightUnit = .cm
    @State private var heightCmStr: String = ""
    @State private var heightFtStr: String = ""
    @State private var heightInStr: String = ""
    @State private var weightUnit: WeightUnit = .kg
    @State private var weightStr: String = ""
    @State private var bodyModel: BodyModel = .male
    @State private var goal: TrainingGoal = .muscle
    @State private var experience: ExperienceLevel = .intermediate
    @State private var weeklyGoal: Int = 4
    @State private var initialized: Bool = false

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            VStack(spacing: 0) {
                // Top bar: Back button + progress dots
                HStack {
                    if step != .welcome {
                        Button {
                            Haptics.tap()
                            withAnimation(.spring(duration: 0.35)) {
                                step = Step(rawValue: step.rawValue - 1) ?? .welcome
                            }
                        } label: {
                            Image(systemName: "chevron.left")
                                .font(.system(size: 15.3, weight: .bold))
                                .foregroundStyle(palette.text)
                                .frame(width: 36, height: 36)
                                .glassEffect(.regular.interactive(), in: .circle)
                        }
                        .buttonStyle(.plain)
                    } else {
                        Color.clear.frame(width: 36, height: 36)
                    }

                    Spacer()

                    HStack(spacing: 5.4) {
                        ForEach(Step.allCases, id: \.self) { s in
                            Capsule()
                                .fill(s == step ? palette.accentColor : palette.surface3)
                                .frame(width: s == step ? 22 : 7, height: 6.3)
                                .animation(.spring(duration: 0.3), value: step)
                        }
                    }

                    Spacer()
                    Color.clear.frame(width: 36, height: 36)
                }
                .padding(.horizontal, 16)
                .padding(.top, 9)

                // Step body
                ScrollView {
                    VStack(spacing: 19.8) {
                        switch step {
                        case .welcome: welcomeStep
                        case .name: nameStep
                        case .body: bodyStep
                        case .goal: goalStep
                        case .style: styleStep
                        }
                    }
                    .padding(19.8)
                }

                // Bottom CTA
                VStack(spacing: 10.8) {
                    AccentPillButton(title: ctaTitle, palette: palette) {
                        advance()
                    }

                    if step == .welcome && CloudBackupService.shared.isConfigured {
                        Button("Have a recovery code? Restore") {
                            Haptics.tap()
                            store.showRestoreSheet = true
                        }
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(palette.accentText)
                    } else if step == .style {
                        Button("Skip for now") {
                            finishOnboarding()
                        }
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(palette.text2)
                    }
                }
                .padding(.horizontal, 19.8)
                .padding(.bottom, 19.8)
                .padding(.top, 7.2)
            }
        }
        .onAppear {
            guard !initialized else { return }
            initialized = true
            let region = Locale.current.region?.identifier ?? ""
            if region == "US" || region == "LR" || region == "MM" {
                weightUnit = .lb
                heightUnit = .ft
            }
        }
    }

    private var ctaTitle: String {
        switch step {
        case .welcome: "Get started"
        case .style: "Let’s go"
        default: "Continue"
        }
    }

    // MARK: - Steps

    private var welcomeStep: some View {
        VStack(spacing: 18) {
            Spacer().frame(height: 39.6)
            LogoMarkView(size: 93.6, isDark: palette.isDark, animated: true)
            Text("Train smarter.")
                .font(.system(size: 32.4, weight: .heavy))
                .foregroundStyle(palette.text)
            Text("Log sets fast, track muscle recovery, follow automatic double progression, and keep your data private on your iPhone.")
                .font(.system(size: 14.4))
                .foregroundStyle(palette.text2)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 10.8)
        }
    }

    private var nameStep: some View {
        VStack(alignment: .leading, spacing: 16.2) {
            Text("What should we call you?")
                .font(.system(size: 27, weight: .bold))
                .foregroundStyle(palette.text)
            TextField("Your name", text: $name)
                .font(.system(size: 21.6, weight: .bold))
                .foregroundStyle(palette.text)
                .padding(16.2)
                .background(RoundedRectangle(cornerRadius: 16.2, style: .continuous).fill(palette.surface))
                .overlay(RoundedRectangle(cornerRadius: 16.2, style: .continuous).strokeBorder(palette.sep, lineWidth: 0.5))
                .onSubmit { advance() }
                .onChange(of: name) { _, v in
                    if v.count > 32 { name = String(v.prefix(32)) }
                }
        }
        .padding(.top, 21.6)
    }

    private var bodyStep: some View {
        VStack(alignment: .leading, spacing: 14.4) {
            Text("About you")
                .font(.system(size: 27, weight: .bold))
                .foregroundStyle(palette.text)
            Text("Optional — personalizes recovery speed and bodyweight load estimates.")
                .font(.system(size: 13.5))
                .foregroundStyle(palette.text2)

            VStack(spacing: 12.6) {
                HStack {
                    Text("Age").font(.system(size: 14.4, weight: .semibold)).foregroundStyle(palette.text)
                    Spacer()
                    TextField("Optional", text: $ageStr)
                        .keyboardType(.numberPad)
                        .multilineTextAlignment(.trailing)
                        .font(.system(size: 15.3, weight: .semibold).monospacedDigit())
                        .frame(width: 81)
                    Text("yrs").foregroundStyle(palette.text2)
                }
                .hevyCard(palette)

                HStack {
                    Text("Height").font(.system(size: 14.4, weight: .semibold)).foregroundStyle(palette.text)
                    Spacer()
                    if heightUnit == .cm {
                        TextField("175", text: $heightCmStr)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                            .font(.system(size: 15.3, weight: .semibold).monospacedDigit())
                            .frame(width: 64.8)
                    } else {
                        TextField("5", text: $heightFtStr)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                            .frame(width: 28.8)
                        Text("′").foregroundStyle(palette.text2)
                        TextField("10", text: $heightInStr)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                            .frame(width: 28.8)
                        Text("″").foregroundStyle(palette.text2)
                    }
                    SegmentedGlassPicker(options: [(.cm, "cm"), (.ft, "ft")], selection: $heightUnit, palette: palette, compact: true)
                        .frame(width: 81)
                }
                .hevyCard(palette)

                HStack {
                    Text("Weight").font(.system(size: 14.4, weight: .semibold)).foregroundStyle(palette.text)
                    Spacer()
                    TextField(weightUnit == .kg ? "75" : "165", text: $weightStr)
                        .keyboardType(.decimalPad)
                        .multilineTextAlignment(.trailing)
                        .font(.system(size: 15.3, weight: .semibold).monospacedDigit())
                        .frame(width: 64.8)
                    SegmentedGlassPicker(options: [(.kg, "kg"), (.lb, "lb")], selection: $weightUnit, palette: palette, compact: true)
                        .frame(width: 81)
                }
                .hevyCard(palette)

                VStack(alignment: .leading, spacing: 7.2) {
                    Text("Body model")
                        .font(.system(size: 12.6, weight: .semibold))
                        .foregroundStyle(palette.text2)
                    SegmentedGlassPicker(options: [(.male, "Male"), (.female, "Female")], selection: $bodyModel, palette: palette)
                }
                .hevyCard(palette)
            }
        }
    }

    private var goalStep: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Your training")
                .font(.system(size: 27, weight: .bold))
                .foregroundStyle(palette.text)

            VStack(alignment: .leading, spacing: 9) {
                Text("Main goal")
                    .font(.system(size: 12.6, weight: .semibold))
                    .foregroundStyle(palette.text2)
                HStack(spacing: 9) {
                    goalOption(.muscle, icon: "dumbbell.fill", label: "Build muscle")
                    goalOption(.strength, icon: "bolt.fill", label: "Strength")
                    goalOption(.general, icon: "heart.fill", label: "Fitness")
                }
            }

            VStack(alignment: .leading, spacing: 9) {
                Text("Experience")
                    .font(.system(size: 12.6, weight: .semibold))
                    .foregroundStyle(palette.text2)
                HStack(spacing: 9) {
                    xpOption(.beginner, bars: 1, label: "Beginner")
                    xpOption(.intermediate, bars: 2, label: "Intermediate")
                    xpOption(.advanced, bars: 3, label: "Advanced")
                }
            }

            VStack(spacing: 12.6) {
                Text("Workouts per week")
                    .font(.system(size: 13.5, weight: .semibold))
                    .foregroundStyle(palette.text2)
                HStack(spacing: 23.4) {
                    Button {
                        if weeklyGoal > 1 { weeklyGoal -= 1; Haptics.tick() }
                    } label: {
                        Image(systemName: "minus")
                            .font(.system(size: 18, weight: .bold))
                            .foregroundStyle(palette.text)
                            .frame(width: 43.2, height: 43.2)
                            .glassEffect(.regular.interactive(), in: .circle)
                    }
                    .buttonStyle(.plain)

                    Text("\(weeklyGoal)")
                        .font(.system(size: 41.4, weight: .heavy).monospacedDigit())
                        .foregroundStyle(palette.accentText)
                        .frame(width: 50.4)

                    Button {
                        if weeklyGoal < 7 { weeklyGoal += 1; Haptics.tick() }
                    } label: {
                        Image(systemName: "plus")
                            .font(.system(size: 18, weight: .bold))
                            .foregroundStyle(palette.text)
                            .frame(width: 43.2, height: 43.2)
                            .glassEffect(.regular.interactive(), in: .circle)
                    }
                    .buttonStyle(.plain)
                }
            }
            .frame(maxWidth: .infinity)
            .hevyCard(palette)
        }
    }

    private var styleStep: some View {
        let activeHex = ThemeEngine.activeAccent(for: store.profile).hex

        return VStack(alignment: .leading, spacing: 14.4) {
            Text("Make it yours")
                .font(.system(size: 27, weight: .bold))
                .foregroundStyle(palette.text)

            // Live preview card
            HStack {
                VStack(alignment: .leading, spacing: 3.6) {
                    Text("Hey \(name.isEmpty ? "Athlete" : name) 👋")
                        .font(.system(size: 17.1, weight: .bold))
                        .foregroundStyle(palette.text)
                    Text("3 of \(weeklyGoal) workouts this week")
                        .font(.system(size: 11.7))
                        .foregroundStyle(palette.text2)
                }
                Spacer()
                Text("Start")
                    .font(.system(size: 12.6, weight: .bold))
                    .foregroundStyle(palette.onAccent)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 7.2)
                    .background(Capsule().fill(palette.accentColor))
            }
            .hevyCard(palette)

            VStack(alignment: .leading, spacing: 12.6) {
                Text("Accent colour")
                    .font(.system(size: 12.6, weight: .semibold))
                    .foregroundStyle(palette.text2)
                HueSliderView(currentHex: activeHex, palette: palette) { hex in
                    store.updateProfile { $0.accentHex = hex }
                }

                Text("Appearance")
                    .font(.system(size: 12.6, weight: .semibold))
                    .foregroundStyle(palette.text2)
                SegmentedGlassPicker(
                    options: [(.dark, "Dark"), (.light, "Light"), (.system, "Auto")],
                    selection: Binding(
                        get: { store.profile.theme },
                        set: { t in store.updateProfile { $0.theme = t } }
                    ),
                    palette: palette
                )

                Text("Rest between sets")
                    .font(.system(size: 12.6, weight: .semibold))
                    .foregroundStyle(palette.text2)
                SegmentedGlassPicker(
                    options: [(60, "1m"), (90, "1.5m"), (120, "2m"), (180, "3m")],
                    selection: Binding(
                        get: { store.profile.restSeconds },
                        set: { s in store.updateProfile { $0.restSeconds = s } }
                    ),
                    palette: palette
                )

                Text("Finish")
                    .font(.system(size: 12.6, weight: .semibold))
                    .foregroundStyle(palette.text2)
                SegmentedGlassPicker(
                    options: [(.vivid, "Vivid"), (.matte, "Matte")],
                    selection: Binding(
                        get: { store.profile.resolvedFinish },
                        set: { f in store.updateProfile { $0.finish = f } }
                    ),
                    palette: palette
                )
            }
            .hevyCard(palette)
        }
    }

    private func goalOption(_ g: TrainingGoal, icon: String, label: String) -> some View {
        let on = goal == g
        return Button {
            Haptics.tick()
            goal = g
        } label: {
            VStack(spacing: 7.2) {
                Image(systemName: icon)
                    .font(.system(size: 18, weight: .bold))
                Text(label)
                    .font(.system(size: 11.7, weight: .semibold))
                    .multilineTextAlignment(.center)
            }
            .foregroundStyle(on ? palette.onAccent : palette.text)
            .frame(maxWidth: .infinity)
            .frame(height: 77.4)
            .background(RoundedRectangle(cornerRadius: 16.2, style: .continuous).fill(on ? palette.accentColor : palette.surface))
        }
        .buttonStyle(.plain)
    }

    private func xpOption(_ x: ExperienceLevel, bars: Int, label: String) -> some View {
        let on = experience == x
        return Button {
            Haptics.tick()
            experience = x
        } label: {
            VStack(spacing: 7.2) {
                HStack(spacing: 2.7) {
                    ForEach(1...3, id: \.self) { i in
                        Capsule()
                            .fill(i <= bars ? (on ? palette.onAccent : palette.accentColor) : palette.surface3)
                            .frame(width: 10.8, height: 4.5)
                    }
                }
                Text(label)
                    .font(.system(size: 11.7, weight: .semibold))
            }
            .foregroundStyle(on ? palette.onAccent : palette.text)
            .frame(maxWidth: .infinity)
            .frame(height: 68.4)
            .background(RoundedRectangle(cornerRadius: 16.2, style: .continuous).fill(on ? palette.accentColor : palette.surface))
        }
        .buttonStyle(.plain)
    }

    // MARK: - Validation & Navigation

    private func advance() {
        switch step {
        case .welcome:
            withAnimation(.spring(duration: 0.35)) { step = .name }
        case .name:
            let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else {
                store.showToast("What should we call you?")
                return
            }
            withAnimation(.spring(duration: 0.35)) { step = .body }
        case .body:
            if !ageStr.isEmpty {
                guard let a = Int(ageStr), a >= 10 && a <= 100 else {
                    store.showToast("Age must be between 10 and 100")
                    return
                }
            }
            if heightUnit == .cm && !heightCmStr.isEmpty {
                guard let cm = Double(heightCmStr.replacingOccurrences(of: ",", with: ".")), cm >= 100 && cm <= 250 else {
                    store.showToast("Height must be between 100 and 250 cm")
                    return
                }
            } else if heightUnit == .ft && (!heightFtStr.isEmpty || !heightInStr.isEmpty) {
                let cm = UnitFormat.ftInToCm(ft: Int(heightFtStr) ?? 0, inch: Int(heightInStr) ?? 0)
                guard cm >= 100 && cm <= 250 else {
                    store.showToast("Height must be between 3′3″ and 8′2″")
                    return
                }
            }
            if !weightStr.isEmpty {
                guard let v = Double(weightStr.replacingOccurrences(of: ",", with: ".")) else {
                    store.showToast("Enter a valid weight")
                    return
                }
                let kg = UnitFormat.fromShown(v, unit: weightUnit)
                guard kg >= 25 && kg <= 300 else {
                    store.showToast(weightUnit == .kg ? "Weight must be 25–300 kg" : "Weight must be 55–660 lb")
                    return
                }
            }
            withAnimation(.spring(duration: 0.35)) { step = .goal }
        case .goal:
            withAnimation(.spring(duration: 0.35)) { step = .style }
        case .style:
            finishOnboarding()
        }
    }

    private func finishOnboarding() {
        let finalName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let ageVal = Int(ageStr)
        let heightVal: Double? = {
            if heightUnit == .cm { return Double(heightCmStr.replacingOccurrences(of: ",", with: ".")) }
            if heightFtStr.isEmpty && heightInStr.isEmpty { return nil }
            return UnitFormat.ftInToCm(ft: Int(heightFtStr) ?? 0, inch: Int(heightInStr) ?? 0)
        }()
        let weightVal: Double? = Double(weightStr.replacingOccurrences(of: ",", with: ".")).map {
            (UnitFormat.fromShown($0, unit: weightUnit) * 10.0).rounded() / 10.0
        }

        store.updateProfile { p in
            p.name = finalName.isEmpty ? "Athlete" : finalName
            p.age = ageVal
            p.heightCm = heightVal
            p.weightKg = weightVal
            p.weightUnit = weightUnit
            p.heightUnit = heightUnit
            p.bodyModel = bodyModel
            p.goal = goal
            p.experience = experience
            p.weeklyGoal = weeklyGoal
            p.onboarded = true
        }
        store.markWhatsNewSeen()
        Haptics.success()
        let snap = store.profile
        Task {
            do {
                try await CloudBackupService.shared.syncProfile(snap)
                await store.runCloudBackup()
            } catch {
                if CloudBackupService.shared.isConfigured {
                    store.showToast("Saved on this device — will sync to the cloud next launch")
                }
            }
        }
    }
}
