import SwiftUI

public struct EditSetView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router

    public let initialExerciseId: String
    public let sessionId: String?
    public let setId: String?
    public let palette: AppPalette

    private enum LabelOpt: String, CaseIterable {
        case none = "None"
        case warmup = "Warm-up"
        case drop = "Drop set"
        case failure = "To failure"
    }

    @State private var selectedExerciseId: String = ""
    @State private var repsStr: String = ""
    @State private var weightStr: String = ""
    @State private var effort: Int? = nil
    @State private var note: String = ""
    @State private var label: LabelOpt = .none
    @State private var timestamp: Date = Date()
    @State private var initialized: Bool = false

    private var isEditing: Bool { sessionId != nil && setId != nil }
    private var unit: WeightUnit { store.weightUnit }

    public var body: some View {
        let sortedExercises = store.exercises.sorted { $0.name < $1.name }
        let currentEx = store.exerciseMap[selectedExerciseId]
        let showEffort = (currentEx?.isToFailure ?? false) || effort != nil

        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(spacing: 14.4) {
                    // Exercise picker
                    HStack {
                        Text("Exercise")
                            .font(.system(size: 14.4, weight: .semibold))
                            .foregroundStyle(palette.text)
                        Spacer()
                        Picker("", selection: $selectedExerciseId) {
                            ForEach(sortedExercises) { ex in
                                Text(ex.name).tag(ex.id)
                            }
                        }
                        .tint(palette.accentText)
                    }
                    .hevyCard(palette)

                    // Reps & Weight 2-col card
                    HStack(spacing: 12.6) {
                        VStack(alignment: .leading, spacing: 5.4) {
                            Text(showEffort ? "Reps (optional)" : "Repetitions")
                                .font(.system(size: 11.7, weight: .semibold))
                                .foregroundStyle(palette.text2)
                            TextField("0", text: $repsStr)
                                .keyboardType(.numberPad)
                                .font(.system(size: 21.6, weight: .bold).monospacedDigit())
                                .foregroundStyle(palette.text)
                                .padding(10.8)
                                .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(palette.surface2))
                        }

                        VStack(alignment: .leading, spacing: 5.4) {
                            Text("Weight (\(unit.rawValue))")
                                .font(.system(size: 11.7, weight: .semibold))
                                .foregroundStyle(palette.text2)
                            TextField("0", text: $weightStr)
                                .keyboardType(.decimalPad)
                                .font(.system(size: 21.6, weight: .bold).monospacedDigit())
                                .foregroundStyle(palette.text)
                                .padding(10.8)
                                .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(palette.surface2))
                        }
                    }
                    .hevyCard(palette)

                    // Effort dial if to-failure or effort set
                    if showEffort {
                        VStack(spacing: 9) {
                            Text("How close to failure")
                                .font(.system(size: 13.5, weight: .bold))
                                .foregroundStyle(palette.text)
                            EffortDialView(value: effort, palette: palette) { lvl in
                                effort = lvl
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .hevyCard(palette)
                    }

                    // Notes
                    VStack(alignment: .leading, spacing: 5.4) {
                        Text("Notes")
                            .font(.system(size: 11.7, weight: .semibold))
                            .foregroundStyle(palette.text2)
                        TextField("Add a note…", text: $note)
                            .font(.system(size: 14.4))
                            .foregroundStyle(palette.text)
                            .padding(10.8)
                            .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(palette.surface2))
                            .onChange(of: note) { _, v in
                                if v.count > 200 { note = String(v.prefix(200)) }
                            }
                    }
                    .hevyCard(palette)

                    // Label
                    HStack {
                        Text("Label")
                            .font(.system(size: 14.4, weight: .semibold))
                            .foregroundStyle(palette.text)
                        Spacer()
                        Picker("", selection: $label) {
                            ForEach(LabelOpt.allCases, id: \.self) { opt in
                                Text(opt.rawValue).tag(opt)
                            }
                        }
                        .tint(palette.accentText)
                    }
                    .hevyCard(palette)

                    // Date & Time
                    VStack(alignment: .leading, spacing: 9) {
                        DatePicker("Date & Time", selection: $timestamp, in: ...Date(), displayedComponents: [.date, .hourAndMinute])
                            .font(.system(size: 14.4, weight: .semibold))
                            .foregroundStyle(palette.text)
                            .tint(palette.accentColor)
                        Text("Exact time: \(UnitFormat.fmtExactTime(timestamp.timeIntervalSince1970 * 1000.0))")
                            .font(.system(size: 10.8))
                            .foregroundStyle(palette.text2)
                    }
                    .hevyCard(palette)

                    if let sid = sessionId, let stId = setId {
                        Button {
                            store.confirm("Delete this set? This cannot be undone.", okTitle: "Delete", destructive: true) {
                                store.deleteSet(sessionId: sid, setId: stId)
                                Haptics.tap()
                                router.pop()
                            }
                        } label: {
                            Text("Delete")
                                .font(.system(size: 14.4, weight: .semibold))
                                .foregroundStyle(palette.bad)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 13.5)
                                .background(RoundedRectangle(cornerRadius: 14.4, style: .continuous).fill(palette.bad.opacity(0.12)))
                        }
                        .buttonStyle(.hevyPress)
                    }
                }
                .padding(16)
            }
        }
        .navigationTitle(isEditing ? "Edit Set" : "New Set")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    save()
                } label: {
                    Image(systemName: "checkmark")
                        .font(.system(size: 14.4, weight: .bold))
                        .foregroundStyle(palette.accentText)
                }
            }
        }
        .onAppear {
            guard !initialized else { return }
            initialized = true
            selectedExerciseId = initialExerciseId
            if let sid = sessionId, let stId = setId,
               let sess = store.allSessionsWithActive.first(where: { $0.id == sid }),
               let ex = sess.exercises.first(where: { $0.sets.contains(where: { $0.id == stId }) }),
               let st = ex.sets.first(where: { $0.id == stId }) {
                selectedExerciseId = ex.exerciseId
                repsStr = st.reps > 0 ? "\(st.reps)" : ""
                let shown = UnitFormat.toShown(st.weight, unit: unit)
                weightStr = shown == floor(shown) ? "\(Int(shown))" : "\(shown)"
                effort = st.effort
                note = st.note ?? ""
                if st.isWarmup { label = .warmup }
                else if st.tag == .drop { label = .drop }
                else if st.tag == .failure { label = .failure }
                else { label = .none }
                timestamp = Date(timeIntervalSince1970: (st.completedAt ?? sess.startedAt) / 1000.0)
            } else if let prev = HistoryEngine.loggedSets(store.allSessionsWithActive, exerciseId: initialExerciseId).last?.set {
                repsStr = prev.reps > 0 ? "\(prev.reps)" : ""
                let shown = UnitFormat.toShown(prev.weight, unit: unit)
                weightStr = shown == floor(shown) ? "\(Int(shown))" : "\(shown)"
                effort = prev.effort
            }
        }
    }

    private func save() {
        let ex = store.exerciseMap[selectedExerciseId]
        let isFail = (ex?.isToFailure ?? false) || effort != nil
        let reps = Int(repsStr.trimmingCharacters(in: .whitespaces)) ?? 0
        let wClean = weightStr.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        guard let shownW = wClean.isEmpty ? 0.0 : Double(wClean), shownW >= 0 else {
            store.showToast("Weight must be 0 or more")
            return
        }
        if isFail && reps == 0 && effort == nil {
            store.showToast("Pick how close to failure")
            return
        }
        if !isFail && reps < 1 {
            store.showToast("Enter at least 1 rep")
            return
        }
        let tsMs = timestamp.timeIntervalSince1970 * 1000.0
        if tsMs > UnitFormat.nowMs() + 60_000 {
            store.showToast("That time is in the future")
            return
        }

        let weightKg = UnitFormat.fromShown(shownW, unit: unit)
        let trimmedNote = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let patch = SetPatch(
            weight: weightKg,
            reps: reps,
            note: trimmedNote.isEmpty ? .some(nil) : .some(trimmedNote),
            warmup: label == .warmup ? .some(true) : .some(nil),
            tag: label == .drop ? .some(.drop) : (label == .failure ? .some(.failure) : .some(nil)),
            completedAt: .some(tsMs),
            effort: .some(effort)
        )

        if let sid = sessionId, let stId = setId {
            store.updateSet(sessionId: sid, setId: stId, patch: patch, exerciseId: selectedExerciseId)
            Haptics.success()
            store.showToast("Set updated")
        } else {
            let res = store.logSet(exerciseId: selectedExerciseId, weight: weightKg, reps: reps, effort: effort)
            store.updateSet(sessionId: res.sessionId, setId: res.setId, patch: patch, exerciseId: selectedExerciseId)
            Haptics.success()
            store.showToast("Set logged")
        }
        router.pop()
    }
}
