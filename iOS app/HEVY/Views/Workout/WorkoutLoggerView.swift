import SwiftUI
import UIKit

public struct WorkoutLoggerView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    public let palette: AppPalette

    @State private var lastInteraction: Date = Date()
    @State private var standbyActive: Bool = false
    @State private var tagHintSeen: Bool = UserDefaults.standard.bool(forKey: "hevy-tag-hint-seen")
    @State private var lastRestEndNotified: Double = 0

    private var unit: WeightUnit { store.weightUnit }

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            if let active = store.active {
                let totalSets = active.exercises.reduce(0) { $0 + $1.sets.count }
                let doneSets = active.exercises.reduce(0) { $0 + $1.sets.filter(\.done).count }
                let progress = totalSets > 0 ? Double(doneSets) / Double(totalSets) : 0
                let liveVolume = computeLiveVolume(active)
                let visibleCards = active.exercises.filter { $0.supersetOf == nil }

                VStack(spacing: 0) {
                    // Sticky Header
                    VStack(spacing: 9) {
                        HStack(spacing: 9) {
                            Button {
                                Haptics.tap()
                                router.workoutOpen = false
                            } label: {
                                Image(systemName: "chevron.down")
                                    .font(.system(size: 16.2, weight: .bold))
                                    .foregroundStyle(palette.text)
                                    .frame(width: 36, height: 36)
                                    .hevySolid(palette, in: .circle)
                            }
                            .buttonStyle(.hevyPress)

                            TimelineView(.periodic(from: .now, by: 1.0)) { tl in
                                let nowMs = tl.date.timeIntervalSince1970 * 1000.0
                                Text(UnitFormat.fmtClock(nowMs - active.startedAt))
                                    .font(.system(size: 16.2, weight: .bold).monospacedDigit())
                                    .foregroundStyle(palette.text)
                                    .onChange(of: tl.date) { _, date in
                                        checkIdleAndRest(now: date, active: active)
                                    }
                            }

                            Spacer()

                            Button {
                                bumpActivity()
                                Haptics.tap()
                                router.present(.reorderWorkout)
                            } label: {
                                Image(systemName: "arrow.up.arrow.down")
                                    .font(.system(size: 13.5, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                    .frame(width: 36, height: 36)
                                    .hevySolid(palette, in: .circle)
                            }
                            .buttonStyle(.hevyPress)

                            Button {
                                bumpActivity()
                                initiateFinish(active: active, doneSets: doneSets, totalSets: totalSets)
                            } label: {
                                Text("Finish")
                                    .font(.system(size: 13.5, weight: .bold))
                                    .foregroundStyle(palette.onAccent)
                                    .padding(.horizontal, 16.2)
                                    .frame(height: 36)
                                    .background(Capsule().fill(palette.accentColor))
                            }
                            .buttonStyle(.hevyPress)
                        }

                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                Capsule().fill(palette.surface3)
                                Capsule()
                                    .fill(palette.accentColor)
                                    .frame(width: geo.size.width * CGFloat(progress))
                                    .animation(.spring(duration: 0.35), value: progress)
                            }
                        }
                        .frame(height: 3.6)
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 7.2)
                    .padding(.bottom, 9)

                    // Scrollable workout body
                    ScrollView {
                        VStack(alignment: .leading, spacing: 14.4) {
                            // Editable workout title
                            TextField("Workout", text: Binding(
                                get: { active.name },
                                set: { val in
                                    bumpActivity()
                                    store.updateActive { $0.name = val }
                                }
                            ))
                            .font(.system(size: 25.2, weight: .heavy))
                            .foregroundStyle(palette.text)

                            // Live 3-stat strip
                            HStack(spacing: 10.8) {
                                statBox("Volume", UnitFormat.fmtVolume(liveVolume, unit: unit))
                                statBox("Sets", "\(doneSets)/\(totalSets)")
                                statBox("Rest timer", "\(store.profile.restSeconds)s")
                            }

                            // Exercise Cards
                            ForEach(Array(visibleCards.enumerated()), id: \.element.id) { cardIndex, sessEx in
                                exerciseCard(sessEx, isFirst: cardIndex == 0, active: active)
                            }

                            // Bottom Actions
                            AccentPillButton(title: "Add Exercise", systemImage: "plus", palette: palette) {
                                bumpActivity()
                                router.present(.picker(PickerRequest(title: "Add Exercises", suggest: [], single: false) { ids in
                                    addExercises(ids)
                                }))
                            }
                            .padding(.top, 3.6)

                            Button {
                                bumpActivity()
                                store.confirm("Discard this workout? Nothing will be saved.", okTitle: "Discard", destructive: true) {
                                    Haptics.tap()
                                    store.discardWorkout()
                                    router.workoutOpen = false
                                }
                            } label: {
                                Text("Discard Workout")
                                    .font(.system(size: 14.4, weight: .semibold))
                                    .foregroundStyle(palette.bad)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 12.6)
                                    .background(RoundedRectangle(cornerRadius: 14.4, style: .continuous).fill(palette.bad.opacity(0.12)))
                            }
                            .buttonStyle(.hevyPress)
                        }
                        .padding(.horizontal, 16)
                        .padding(.bottom, active.restEnd != nil ? 110 : 40)
                    }
                    .scrollDismissesKeyboard(.interactively)
                }
                .scaleEffect(standbyActive ? 0.94 : 1.0)
                .animation(.easeInOut(duration: 0.5), value: standbyActive)

                // Floating Liquid Glass Rest Timer Pill
                if let restEnd = active.restEnd {
                    VStack {
                        Spacer()
                        restTimerPill(restEnd: restEnd)
                            .padding(.horizontal, 16)
                            .padding(.bottom, 16)
                    }
                }

                // OLED Standby Screensaver Overlay
                if standbyActive {
                    IdleDimOverlay(
                        session: active,
                        exercises: store.exerciseMap,
                        restDurationSec: store.profile.restSeconds,
                        palette: palette
                    ) {
                        bumpActivity()
                    }
                }
            }
        }
        .simultaneousGesture(
            DragGesture(minimumDistance: 0)
                .onChanged { _ in bumpActivity() }
        )
        .onAppear {
            UIApplication.shared.isIdleTimerDisabled = true
            lastInteraction = Date()
        }
        .onDisappear {
            UIApplication.shared.isIdleTimerDisabled = false
        }
    }

    // MARK: - Exercise Card

    private func exerciseCard(_ sessEx: SessionExercise, isFirst: Bool, active: Session) -> some View {
        let model = store.exerciseMap[sessEx.exerciseId]
        let isToFailure = model?.isToFailure ?? false
        let isBW = model?.equipment == .bodyweight
        let bwShare = BodyweightMath.bodyweightShare(model)
        let bwAddedKg = BodyweightMath.bodyweightFor(model, bodyKg: store.profile.weightKg)
        let suggestion = ProgressionEngine.suggestFor(
            sessions: store.sessions,
            exercise: model,
            before: active.startedAt,
            unit: unit
        )
        let prevSets = StatsEngine.previousSets(store.sessions, exerciseId: sessEx.exerciseId, before: active.startedAt)
        let own = SetOperations.ownSets(sessEx)
        let lastDoneOwn = own.last(where: { $0.set.done })
        let showFormBtn = store.profile.experience == .beginner
            && ExerciseCatalog.shared.hasImage(for: sessEx.exerciseId)
            && !ExerciseCatalog.shared.cues(for: sessEx.exerciseId).isEmpty

        return VStack(alignment: .leading, spacing: 9) {
            // Card Header
            HStack(alignment: .top, spacing: 9) {
                VStack(alignment: .leading, spacing: 2.7) {
                    Text(model?.name ?? sessEx.exerciseId)
                        .font(.system(size: 17.1, weight: .bold))
                        .foregroundStyle(palette.accentText)

                    if let model {
                        let musclesText = model.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", ")
                        Text(musclesText)
                            .font(.system(size: 10.8, weight: .medium))
                            .foregroundStyle(palette.text2)
                    }

                    if let s = suggestion {
                        HStack(spacing: 3.6) {
                            Image(systemName: s.kind == .reset ? "arrow.counterclockwise" : "arrow.up.right")
                                .font(.system(size: 9.9, weight: .bold))
                            Text(s.detail.isEmpty ? s.head : "\(s.head) · \(s.detail)")
                                .font(.system(size: 10.8, weight: .semibold))
                        }
                        .foregroundStyle(s.kind == .reset ? palette.warn : palette.good)
                        .padding(.top, 1.8)
                    }

                    if isBW && bwShare > 0 {
                        Text(
                            bwAddedKg.map { "Counts \(UnitFormat.fmtWeight($0, unit: unit)) of body weight" }
                                ?? "Set body weight in Settings to count it"
                        )
                        .font(.system(size: 9.9, weight: .medium))
                        .foregroundStyle(palette.text3)
                    }
                }

                Spacer()

                HStack(spacing: 5.4) {
                    Button {
                        bumpActivity()
                        toggleFailureMode(for: sessEx.exerciseId)
                    } label: {
                        HStack(spacing: 3.6) {
                            Image(systemName: isToFailure ? "flame.fill" : "number")
                                .font(.system(size: 9.9, weight: .bold))
                            Text(isToFailure ? "Failure" : "Reps")
                                .font(.system(size: 10.8, weight: .semibold))
                        }
                        .foregroundStyle(isToFailure ? palette.accentText : palette.text2)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5.4)
                        .background(Capsule().fill(isToFailure ? palette.accentSoft : palette.surface2))
                    }
                    .buttonStyle(.hevyPress)

                    Button {
                        bumpActivity()
                        store.confirm("Remove \(model?.name ?? "exercise")?", okTitle: "Remove", destructive: true) {
                            Haptics.tap()
                            store.updateActive { s in
                                s.exercises.removeAll { $0.id == sessEx.id || $0.supersetOf == sessEx.id }
                            }
                        }
                    } label: {
                        Image(systemName: "trash")
                            .font(.system(size: 11.7, weight: .semibold))
                            .foregroundStyle(palette.text2)
                            .frame(width: 27, height: 27)
                            .background(Circle().fill(palette.surface2))
                    }
                    .buttonStyle(.hevyPress)
                }
            }

            if isFirst && !tagHintSeen {
                HStack(spacing: 5.4) {
                    Text("Tap a set number to mark it Warm-up, Failure or Drop set")
                        .font(.system(size: 10.8))
                        .foregroundStyle(palette.text2)
                    Spacer()
                    Button {
                        UserDefaults.standard.set(true, forKey: "hevy-tag-hint-seen")
                        tagHintSeen = true
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(palette.text3)
                    }
                    .buttonStyle(.hevyPress)
                }
                .padding(.horizontal, 9)
                .padding(.vertical, 5.4)
                .background(RoundedRectangle(cornerRadius: 9).fill(palette.surface2.opacity(0.6)))
            }

            // Table Column Header
            HStack(spacing: 7.2) {
                Text("SET")
                    .frame(width: 30.6, alignment: .center)
                Text("PREVIOUS")
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button {
                    bumpActivity()
                    flipWeightUnit()
                } label: {
                    Text((isBW ? "+\(unit.rawValue)" : unit.rawValue).uppercased())
                        .underline()
                        .foregroundStyle(palette.accentText)
                }
                .buttonStyle(.hevyPress)
                .frame(width: 61.2, alignment: .center)
                Text(isToFailure ? "EFFORT" : "REPS")
                    .frame(width: 55.8, alignment: .center)
                Color.clear.frame(width: 30.6)
            }
            .font(.system(size: 9.9, weight: .bold))
            .foregroundStyle(palette.text3)
            .padding(.top, 1.8)

            // Set Rows (own sets + paired superset rows right below each parent)
            VStack(spacing: 5.4) {
                let workingNums = computeWorkingNumbers(own.map(\.set))
                ForEach(Array(own.enumerated()), id: \.element.set.id) { localIdx, entry in
                    let st = entry.set
                    let prev = localIdx < prevSets.count ? prevSets[localIdx] : nil
                    setRowView(
                        sessEx: sessEx,
                        set: st,
                        setIndexInEx: entry.index,
                        workingNumber: workingNums[localIdx],
                        prevSample: prev,
                        isToFailure: isToFailure,
                        isSupersetRow: false,
                        active: active
                    )

                    // Render any superset sets paired with this set right underneath
                    let paired = SetOperations.pairedSets(in: active, setId: st.id)
                    ForEach(paired, id: \.set.id) { pRef in
                        let partnerModel = store.exerciseMap[pRef.exercise.exerciseId]
                        setRowView(
                            sessEx: pRef.exercise,
                            set: pRef.set,
                            setIndexInEx: pRef.index,
                            workingNumber: nil,
                            prevSample: nil,
                            isToFailure: partnerModel?.isToFailure ?? false,
                            isSupersetRow: true,
                            active: active
                        )
                    }
                }
            }

            // Inline Chain Chips (+ Drop Set / + Superset) beneath last completed set
            if let lastDone = lastDoneOwn {
                let partnerId = sessEx.supersetWith
                let partnerName = partnerId.flatMap { store.exerciseMap[$0]?.name }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 7.2) {
                        Button {
                            bumpActivity()
                            let step = ProgressionEngine.weightStep(weight: lastDone.set.weight, equipment: model?.equipment ?? .machine, unit: unit)
                            let safeStep = step > 0 ? step : (unit == .lb ? 2.5 / UnitFormat.lbPerKg : 2.5)
                            Haptics.tap()
                            store.updateActive { s in
                                s = SetOperations.addDropSet(s, exId: sessEx.id, afterSetId: lastDone.set.id, stepKg: safeStep)
                                s.restEnd = nil
                            }
                            Task { await NotificationService.shared.cancelRestTimer() }
                        } label: {
                            Label("Drop Set", systemImage: "plus")
                                .font(.system(size: 10.8, weight: .semibold))
                                .foregroundStyle(palette.dropTag)
                                .padding(.horizontal, 9.9)
                                .padding(.vertical, 5.4)
                                .background(Capsule().fill(palette.dropTag.opacity(0.15)))
                        }
                        .buttonStyle(.hevyPress)

                        Button {
                            bumpActivity()
                            if let partnerId {
                                addSupersetPartner(partnerId: partnerId, owner: sessEx, afterSetId: lastDone.set.id)
                            } else {
                                openSupersetPicker(owner: sessEx, afterSetId: lastDone.set.id, active: active)
                            }
                        } label: {
                            Label(partnerName.map { "Superset · \($0)" } ?? "Superset", systemImage: "plus")
                                .font(.system(size: 10.8, weight: .semibold))
                                .foregroundStyle(palette.accentText)
                                .padding(.horizontal, 9.9)
                                .padding(.vertical, 5.4)
                                .background(Capsule().fill(palette.accentSoft))
                        }
                        .buttonStyle(.hevyPress)

                        if partnerId != nil {
                            Button {
                                bumpActivity()
                                openSupersetPicker(owner: sessEx, afterSetId: lastDone.set.id, active: active)
                            } label: {
                                Text("Change")
                                    .font(.system(size: 10.8, weight: .semibold))
                                    .foregroundStyle(palette.text2)
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 5.4)
                                    .background(Capsule().fill(palette.surface2))
                            }
                            .buttonStyle(.hevyPress)
                        }
                    }
                }
                .padding(.top, 1.8)
            }

            // Card Footer Buttons (+ Add Set, beginner Form, - Remove Last Set)
            HStack(spacing: 7.2) {
                Button {
                    bumpActivity()
                    Haptics.tap()
                    store.updateActive { s in
                        guard let ei = s.exercises.firstIndex(where: { $0.id == sessEx.id }) else { return }
                        let last = s.exercises[ei].sets.last(where: { $0.pairedWith == nil })
                        let fresh = SetEntry(id: UnitFormat.uid(), weight: last?.weight ?? 0, reps: last?.reps ?? 10, done: false)
                        s.exercises[ei].sets.append(fresh)
                    }
                } label: {
                    HStack(spacing: 5.4) {
                        Image(systemName: "plus")
                            .font(.system(size: 11.7, weight: .bold))
                        Text("Add Set")
                            .font(.system(size: 12.6, weight: .semibold))
                    }
                    .foregroundStyle(palette.text)
                    .frame(maxWidth: .infinity)
                    .frame(height: 34.2)
                    .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(palette.surface2))
                }
                .buttonStyle(.hevyPress)

                if showFormBtn {
                    Button {
                        bumpActivity()
                        Haptics.tap()
                        router.present(.form(exerciseId: sessEx.exerciseId))
                    } label: {
                        HStack(spacing: 4.5) {
                            Image(systemName: "play.circle.fill")
                                .font(.system(size: 12.6))
                            Text("Form")
                                .font(.system(size: 12.6, weight: .semibold))
                        }
                        .foregroundStyle(palette.accentText)
                        .padding(.horizontal, 12.6)
                        .frame(height: 34.2)
                        .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(palette.accentSoft))
                    }
                    .buttonStyle(.hevyPress)
                }

                Button {
                    bumpActivity()
                    Haptics.tap()
                    store.updateActive { s in
                        guard let ei = s.exercises.firstIndex(where: { $0.id == sessEx.id }),
                              !s.exercises[ei].sets.isEmpty else { return }
                        s.exercises[ei].sets.removeLast()
                    }
                } label: {
                    Image(systemName: "minus")
                        .font(.system(size: 12.6, weight: .bold))
                        .foregroundStyle(sessEx.sets.isEmpty ? palette.text3 : palette.text2)
                        .frame(width: 36, height: 34.2)
                        .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(palette.surface2))
                }
                .buttonStyle(.hevyPress)
                .disabled(sessEx.sets.isEmpty)
            }
            .padding(.top, 3.6)
        }
        .hevyCard(palette)
    }

    private func setRowView(
        sessEx: SessionExercise,
        set st: SetEntry,
        setIndexInEx: Int,
        workingNumber: Int?,
        prevSample: PreviousSetSample?,
        isToFailure: Bool,
        isSupersetRow: Bool,
        active: Session
    ) -> some View {
        let badgeLabel: String = {
            if isSupersetRow { return "↳" }
            if st.isWarmup { return "W" }
            if st.tag == .drop { return "D" }
            if st.tag == .failure { return "F" }
            return workingNumber.map(String.init) ?? "1"
        }()
        let badgeColor: Color = {
            if isSupersetRow { return palette.accentText }
            if st.isWarmup { return palette.warn }
            if st.tag == .drop { return palette.dropTag }
            if st.tag == .failure { return palette.bad }
            return palette.text2
        }()

        let shownW = UnitFormat.toShown(st.weight, unit: unit)
        let weightBinding = Binding<String>(
            get: {
                if shownW == 0 { return "" }
                return shownW == floor(shownW) ? "\(Int(shownW))" : "\(shownW)"
            },
            set: { raw in
                bumpActivity()
                let clean = raw.replacingOccurrences(of: ",", with: ".")
                let kg = UnitFormat.fromShown(max(0, Double(clean) ?? 0), unit: unit)
                editSetWithCatchUp(exId: sessEx.id, setId: st.id) { $0.weight = kg }
            }
        )
        let repsBinding = Binding<String>(
            get: { st.reps > 0 ? "\(st.reps)" : "" },
            set: { raw in
                bumpActivity()
                let r = max(0, Int(raw.filter(\.isNumber)) ?? 0)
                editSetWithCatchUp(exId: sessEx.id, setId: st.id) { $0.reps = r }
            }
        )

        return HStack(spacing: 7.2) {
            // Set number / tag Menu
            Menu {
                Button {
                    setTag(exId: sessEx.id, setId: st.id, warmup: true, tag: nil)
                } label: {
                    Label("Warm-up (W)", systemImage: "flame")
                }
                Button {
                    setTag(exId: sessEx.id, setId: st.id, warmup: nil, tag: nil)
                } label: {
                    Label("Working set", systemImage: "number")
                }
                Button {
                    setTag(exId: sessEx.id, setId: st.id, warmup: nil, tag: .failure)
                } label: {
                    Label("Failure (F)", systemImage: "bolt.fill")
                }
                if !isSupersetRow {
                    Button {
                        setTag(exId: sessEx.id, setId: st.id, warmup: nil, tag: .drop)
                    } label: {
                        Label("Drop set (D)", systemImage: "arrow.down.right")
                    }
                }
                Divider()
                Button(role: .destructive) {
                    Haptics.tap()
                    store.deleteSet(sessionId: active.id, setId: st.id)
                } label: {
                    Label("Delete set", systemImage: "trash")
                }
            } label: {
                Text(badgeLabel)
                    .font(.system(size: 11.7, weight: .bold).monospacedDigit())
                    .foregroundStyle(badgeColor)
                    .frame(width: 30.6, height: 30.6)
                    .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(palette.surface2))
            }

            // Previous / Sub-row label
            if isSupersetRow {
                VStack(alignment: .leading, spacing: 0.9) {
                    Text("Superset")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(palette.accentText)
                    Text(store.exerciseMap[sessEx.exerciseId]?.name ?? "Partner")
                        .font(.system(size: 10.8, weight: .medium))
                        .foregroundStyle(palette.text2)
                        .lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            } else if st.tag == .drop {
                Text("Drop set")
                    .font(.system(size: 10.8, weight: .semibold))
                    .foregroundStyle(palette.dropTag)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else if let prev = prevSample {
                Button {
                    bumpActivity()
                    Haptics.tick()
                    store.updateActive { s in
                        guard let ei = s.exercises.firstIndex(where: { $0.id == sessEx.id }),
                              let si = s.exercises[ei].sets.firstIndex(where: { $0.id == st.id }) else { return }
                        s.exercises[ei].sets[si].weight = prev.weight
                        s.exercises[ei].sets[si].reps = prev.reps
                        s.exercises[ei].sets[si].effort = prev.effort
                    }
                } label: {
                    Text(UnitFormat.fmtSet(weight: prev.weight, reps: prev.reps, effort: prev.effort, unit: unit))
                        .font(.system(size: 10.8, weight: .medium).monospacedDigit())
                        .foregroundStyle(palette.text3)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.hevyPress)
            } else {
                Text("—")
                    .font(.system(size: 11.7))
                    .foregroundStyle(palette.text3)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }

            // Weight input
            TextField("0", text: weightBinding)
                .keyboardType(.decimalPad)
                .multilineTextAlignment(.center)
                .font(.system(size: 14.4, weight: .bold).monospacedDigit())
                .foregroundStyle(palette.text)
                .frame(width: 61.2, height: 32.4)
                .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(palette.surface2))

            // Reps input OR Effort badge
            if isToFailure {
                Button {
                    bumpActivity()
                    openEffortSheet(sessEx: sessEx, set: st, setIndex: setIndexInEx)
                } label: {
                    EffortBadgeView(value: st.effort, palette: palette)
                        .frame(width: 55.8, height: 32.4)
                        .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(palette.surface2))
                }
                .buttonStyle(.hevyPress)
            } else {
                TextField("0", text: repsBinding)
                    .keyboardType(.numberPad)
                    .multilineTextAlignment(.center)
                    .font(.system(size: 14.4, weight: .bold).monospacedDigit())
                    .foregroundStyle(palette.text)
                    .frame(width: 55.8, height: 32.4)
                    .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(palette.surface2))
            }

            // Complete check button
            Button {
                bumpActivity()
                toggleSetDone(sessEx: sessEx, set: st, setIndexInEx: setIndexInEx, isToFailure: isToFailure, active: active)
            } label: {
                ZStack {
                    RoundedRectangle(cornerRadius: 9, style: .continuous)
                        .fill(st.done ? palette.good : palette.surface2)
                    Image(systemName: "checkmark")
                        .font(.system(size: 13.5, weight: .heavy))
                        .foregroundStyle(st.done ? .black : palette.text3)
                }
                .frame(width: 30.6, height: 32.4)
            }
            .buttonStyle(.hevyPress)
        }
        .padding(.vertical, 4.5)
        .padding(.horizontal, 5.4)
        .background(
            RoundedRectangle(cornerRadius: 12.6, style: .continuous)
                .fill(st.done ? palette.good.opacity(0.11) : Color.clear)
        )
    }

    // MARK: - Rest Timer Pill

    private func restTimerPill(restEnd: Double) -> some View {
        TimelineView(.periodic(from: .now, by: 0.25)) { tl in
            let nowMs = tl.date.timeIntervalSince1970 * 1000.0
            let remMs = max(0.0, restEnd - nowMs)
            let totalMs = max(1.0, Double(store.profile.restSeconds) * 1000.0)
            let frac = min(1.0, remMs / totalMs)

            HStack(spacing: 10.8) {
                Image(systemName: "timer")
                    .font(.system(size: 14.4, weight: .bold))
                    .foregroundStyle(palette.accentText)

                Text(UnitFormat.fmtClock(remMs))
                    .font(.system(size: 18, weight: .bold).monospacedDigit())
                    .foregroundStyle(palette.text)
                    .lineLimit(1)
                    .fixedSize()

                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(palette.surface3)
                        Capsule()
                            .fill(palette.accentColor)
                            .frame(width: geo.size.width * CGFloat(frac))
                    }
                }
                .frame(height: 4.5)
                .frame(minWidth: 24)
                .layoutPriority(-1)

                HStack(spacing: 5.4) {
                    restAdjustBtn("−15") { adjustRest(-15_000) }
                    restAdjustBtn("+15") { adjustRest(15_000) }
                    Button {
                        bumpActivity()
                        Haptics.tap()
                        store.updateActive { $0.restEnd = nil }
                        Task { await NotificationService.shared.cancelRestTimer() }
                    } label: {
                        Text("Skip")
                            .font(.system(size: 11.7, weight: .bold))
                            .foregroundStyle(palette.accentText)
                            .lineLimit(1)
                            .fixedSize()
                            .padding(.horizontal, 7.2)
                            .padding(.vertical, 4.5)
                    }
                    .buttonStyle(.hevyPress)
                }
                .fixedSize()
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10.8)
            .hevyFloatingGlass(palette, in: .capsule)
            .shadow(color: .black.opacity(palette.isDark ? 0.38 : 0.12), radius: 18, y: 8)
        }
    }

    private func restAdjustBtn(_ title: String, action: @escaping () -> Void) -> some View {
        Button {
            bumpActivity()
            Haptics.tick()
            action()
        } label: {
            Text(title)
                .lineLimit(1)
                .fixedSize()
                .font(.system(size: 10.8, weight: .bold).monospacedDigit())
                .foregroundStyle(palette.text)
                .padding(.horizontal, 7.2)
                .padding(.vertical, 4.5)
                .background(Capsule().fill(palette.surface2))
        }
        .buttonStyle(.hevyPress)
    }

    // MARK: - Actions & Logic

    private func statBox(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2.7) {
            Text(title)
                .font(.system(size: 10.8, weight: .medium))
                .foregroundStyle(palette.text2)
            Text(value)
                .font(.system(size: 15.3, weight: .bold).monospacedDigit())
                .foregroundStyle(palette.text)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .hevyCard(palette, cornerRadius: 14.4, padding: 12)
    }

    private func computeLiveVolume(_ active: Session) -> Double {
        var total = 0.0
        for ex in active.exercises {
            let bw = BodyweightMath.bodyweightFor(store.exerciseMap[ex.exerciseId], bodyKg: store.profile.weightKg) ?? 0
            for st in ex.sets where st.done {
                total += (st.weight + (st.bw ?? bw)) * Double(st.reps)
            }
        }
        return total
    }

    private func computeWorkingNumbers(_ sets: [SetEntry]) -> [Int?] {
        var n = 0
        return sets.map { st in
            if st.isWarmup || st.tag == .drop { return nil }
            n += 1
            return n
        }
    }

    private func setTag(exId: String, setId: String, warmup: Bool?, tag: SetTag?) {
        UserDefaults.standard.set(true, forKey: "hevy-tag-hint-seen")
        tagHintSeen = true
        Haptics.tick()
        store.updateActive { s in
            guard let ei = s.exercises.firstIndex(where: { $0.id == exId }),
                  let si = s.exercises[ei].sets.firstIndex(where: { $0.id == setId }) else { return }
            s.exercises[ei].sets[si].warmup = warmup
            s.exercises[ei].sets[si].tag = tag
        }
    }

    private func editSetWithCatchUp(exId: String, setId: String, mutate: @escaping (inout SetEntry) -> Void) {
        let now = UnitFormat.nowMs()
        store.updateActive { s in
            guard let ei = s.exercises.firstIndex(where: { $0.id == exId }) else { return }
            let ex = store.exerciseMap[s.exercises[ei].exerciseId]
            let isFail = ex?.isToFailure ?? false
            s.exercises[ei].sets = SetOperations.editSetCatchUp(
                sets: s.exercises[ei].sets,
                setId: setId,
                patch: mutate,
                filled: { st in isFail ? (st.effort != nil) : (st.reps > 0) },
                now: now
            )
        }
    }

    private func toggleSetDone(sessEx: SessionExercise, set st: SetEntry, setIndexInEx: Int, isToFailure: Bool, active: Session) {
        if st.done {
            Haptics.tick()
            store.updateActive { s in
                guard let ei = s.exercises.firstIndex(where: { $0.id == sessEx.id }),
                      let si = s.exercises[ei].sets.firstIndex(where: { $0.id == st.id }) else { return }
                s.exercises[ei].sets[si].done = false
                s.exercises[ei].sets[si].completedAt = nil
            }
            return
        }

        if isToFailure && st.effort == nil {
            openEffortSheet(sessEx: sessEx, set: st, setIndex: setIndexInEx)
            return
        }

        // Sequential set check: ensure earlier unchecked own sets have values
        if st.pairedWith == nil {
            for j in 0..<setIndexInEx {
                let prev = sessEx.sets[j]
                if !prev.done && prev.pairedWith == nil {
                    let ok = isToFailure ? (prev.effort != nil) : (prev.reps > 0)
                    if !ok {
                        Haptics.warning()
                        store.showToast("Fill in set \(j + 1) first")
                        return
                    }
                }
            }
        }

        completeSet(sessEx: sessEx, setId: st.id, setIndexInEx: setIndexInEx, effort: nil)
    }

    private func completeSet(sessEx: SessionExercise, setId: String, setIndexInEx: Int, effort: Int?) {
        let now = UnitFormat.nowMs()
        Haptics.success()
        var shouldStartRest = false
        var nextRestEnd: Double? = nil

        store.updateActive { s in
            guard let ei = s.exercises.firstIndex(where: { $0.id == sessEx.id }),
                  let si = s.exercises[ei].sets.firstIndex(where: { $0.id == setId }) else { return }

            if let effort { s.exercises[ei].sets[si].effort = effort }
            s.exercises[ei].sets[si].done = true
            s.exercises[ei].sets[si].completedAt = now

            // Auto-complete earlier filled unchecked main sets
            if s.exercises[ei].sets[si].pairedWith == nil {
                for j in 0..<si {
                    if !s.exercises[ei].sets[j].done && s.exercises[ei].sets[j].pairedWith == nil {
                        s.exercises[ei].sets[j].done = true
                        s.exercises[ei].sets[j].completedAt = now
                    }
                }
            }

            let followUp = SetOperations.hasFollowUp(in: s, exercise: s.exercises[ei], index: si)
            if !followUp && store.profile.restSeconds > 0 {
                let end = now + Double(store.profile.restSeconds) * 1000.0
                s.restEnd = end
                shouldStartRest = true
                nextRestEnd = end
            }
        }

        if shouldStartRest, let nextRestEnd {
            Task { await NotificationService.shared.scheduleRestDone(endMs: nextRestEnd) }
        }
    }

    private func openEffortSheet(sessEx: SessionExercise, set st: SetEntry, setIndex: Int) {
        let name = store.exerciseMap[sessEx.exerciseId]?.name ?? "Exercise"
        router.present(.effort(EffortRequest(title: "\(name) · Set \(setIndex + 1)", value: st.effort) { lvl in
            completeSet(sessEx: sessEx, setId: st.id, setIndexInEx: setIndex, effort: lvl)
        }))
    }

    private func toggleFailureMode(for exerciseId: String) {
        guard var ex = store.exerciseMap[exerciseId] else { return }
        let next = !ex.isToFailure
        ex.toFailure = next ? true : nil
        store.saveExercise(ex)
        Haptics.tap()
        store.showToast(next ? "\(ex.name): logging closeness to failure" : "\(ex.name): logging counted reps")
    }

    private func flipWeightUnit() {
        let next: WeightUnit = unit == .kg ? .lb : .kg
        store.updateProfile { $0.weightUnit = next }
        Haptics.tap()
        store.showToast("Switched to \(next == .lb ? "pounds (lb)" : "kilograms (kg)")")
    }

    private func addExercises(_ ids: [String]) {
        let now = UnitFormat.nowMs()
        store.updateActive { s in
            for id in ids {
                let suggestion = ProgressionEngine.suggestFor(sessions: store.sessions, exercise: store.exerciseMap[id], before: now, unit: unit)
                let sets = ProgressionEngine.plannedSets(suggestion, count: 3, defaultReps: 10).map {
                    SetEntry(id: UnitFormat.uid(), weight: $0.weight, reps: $0.reps, done: false)
                }
                s.exercises.append(SessionExercise(id: UnitFormat.uid(), exerciseId: id, sets: sets))
            }
        }
    }

    private func openSupersetPicker(owner: SessionExercise, afterSetId: String, active: Session) {
        guard let base = store.exerciseMap[owner.exerciseId] else { return }
        let picks = SupersetEngine.supersetPicks(
            base: base,
            library: store.exercises,
            inWorkout: active.exercises.map(\.exerciseId),
            sessions: store.sessions
        )
        router.present(.picker(PickerRequest(title: "Superset with \(base.name)", suggest: picks, single: true) { ids in
            guard let partnerId = ids.first else { return }
            addSupersetPartner(partnerId: partnerId, owner: owner, afterSetId: afterSetId)
        }))
    }

    private func addSupersetPartner(partnerId: String, owner: SessionExercise, afterSetId: String) {
        let prev = StatsEngine.previousSets(store.sessions, exerciseId: partnerId, before: UnitFormat.nowMs()).first
        let guess = prev.map { (weight: $0.weight, reps: $0.reps) }
        Haptics.tap()
        store.updateActive { s in
            s = SetOperations.addSupersetSet(s, exId: owner.id, afterSetId: afterSetId, partnerExerciseId: partnerId, guess: guess)
            s.restEnd = nil
        }
        Task { await NotificationService.shared.cancelRestTimer() }
    }

    private func adjustRest(_ deltaMs: Double) {
        var newEnd: Double? = nil
        store.updateActive { s in
            guard let cur = s.restEnd else { return }
            let next = cur + deltaMs
            if next <= UnitFormat.nowMs() {
                s.restEnd = nil
            } else {
                s.restEnd = next
                newEnd = next
            }
        }
        Task {
            if let newEnd {
                await NotificationService.shared.scheduleRestDone(endMs: newEnd)
            } else {
                await NotificationService.shared.cancelRestTimer()
            }
        }
    }

    private func initiateFinish(active: Session, doneSets: Int, totalSets: Int) {
        if doneSets == 0 {
            store.confirm("No sets completed. Discard this workout?", okTitle: "Discard", destructive: true) {
                Haptics.tap()
                store.discardWorkout()
                router.workoutOpen = false
            }
            return
        }
        let dropped = max(0, totalSets - doneSets)
        Haptics.tap()
        router.present(.finishWorkout(FinishWorkoutRequest(dropped: dropped) { rating in
            if let saved = store.finishWorkout(rating: rating) {
                let prCount = StatsEngine.sessionPRs(saved, all: store.sessions).count
                router.workoutOpen = false
                router.clearAllAndGo(tab: .sessions, openWorkout: false)
                router.push(.session(id: saved.id))
                store.showToast(prCount > 0 ? "Workout saved · \(UnitFormat.plural(prCount, "new PR")) 🏆" : "Workout saved")
                Task {
                    try? await Task.sleep(nanoseconds: 650_000_000)
                    router.present(.share(.session(id: saved.id)))
                }
            } else {
                router.workoutOpen = false
            }
        }))
    }

    private func bumpActivity() {
        lastInteraction = Date()
        if standbyActive {
            withAnimation(.easeOut(duration: 0.25)) {
                standbyActive = false
            }
        }
    }

    private func checkIdleAndRest(now: Date, active: Session) {
        let nowMs = now.timeIntervalSince1970 * 1000.0
        if let restEnd = active.restEnd, restEnd <= nowMs {
            if lastRestEndNotified != restEnd {
                lastRestEndNotified = restEnd
                Haptics.success()
                store.updateActive { $0.restEnd = nil }
                store.showToast("Rest over — next set")
                bumpActivity()
            }
        }
        let idleLimit = store.profile.resolvedIdleSeconds
        if idleLimit > 0 && !standbyActive && router.activeSheet == nil && router.secondarySheet == nil {
            if now.timeIntervalSince(lastInteraction) >= Double(idleLimit) {
                withAnimation(.easeInOut(duration: 0.8)) {
                    standbyActive = true
                }
            }
        }
    }
}
