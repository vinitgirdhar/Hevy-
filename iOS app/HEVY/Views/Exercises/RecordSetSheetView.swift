import SwiftUI

public struct RecordSetSheetView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    public let exerciseId: String
    public let palette: AppPalette

    private enum ActiveField { case reps, effort, weight }
    private enum LabelChoice: Int, CaseIterable {
        case normal, warmup, drop, failure

        var title: String {
            switch self {
            case .normal: "Label"
            case .warmup: "Warm-up"
            case .drop: "Drop set"
            case .failure: "Failure"
            }
        }

        var next: LabelChoice {
            LabelChoice(rawValue: (rawValue + 1) % LabelChoice.allCases.count) ?? .normal
        }
    }

    @State private var field: ActiveField = .reps
    @State private var repsStr: String = "10"
    @State private var weightStr: String = "0"
    @State private var effort: Int? = nil
    @State private var fresh: Bool = true
    @State private var labelChoice: LabelChoice = .normal
    @State private var note: String = ""
    @State private var initialized: Bool = false

    private var exercise: Exercise? { store.exerciseMap[exerciseId] }
    private var unit: WeightUnit { store.weightUnit }

    private var prevSet: SetEntry? {
        HistoryEngine.loggedSets(store.allSessionsWithActive, exerciseId: exerciseId).last?.set
    }

    public var body: some View {
        let isToFailure = exercise?.isToFailure ?? false
        let steps = UnitFormat.weightSteps(unit: unit)

        ZStack {
            palette.halfSheetBg.ignoresSafeArea()

            VStack(spacing: 12.6) {
                // Split Values Row (matching screenshot 07-record-set.png)
                HStack(spacing: 9) {
                    // Left: Reps or Effort
                    Button {
                        Haptics.tick()
                        field = isToFailure ? .effort : .reps
                        fresh = true
                    } label: {
                        HStack(spacing: 7.2) {
                            if isToFailure {
                                VStack(alignment: .leading, spacing: 1.8) {
                                    Text(effort.map { "\($0)/5" } ?? "–")
                                        .font(.system(size: 28.8, weight: .regular).monospacedDigit())
                                        .foregroundStyle(palette.text)
                                    Text(effort.map { EffortCatalog.meta($0).label } ?? "Effort")
                                        .font(.system(size: 11.7))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer()
                            } else {
                                HStack(alignment: .firstTextBaseline, spacing: 3.6) {
                                    Text(repsStr.isEmpty ? "0" : repsStr)
                                        .font(.system(size: repsStr.count > 3 ? 30 : 38, weight: .regular).monospacedDigit())
                                        .foregroundStyle(palette.text)
                                    Text("rep")
                                        .font(.system(size: 13.5))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer(minLength: 4)
                                HStack(spacing: 9) {
                                    stepperIcon("minus") { bumpReps(-1) }
                                    stepperIcon("plus") { bumpReps(1) }
                                }
                            }
                        }
                        .padding(.horizontal, 12.6)
                        .frame(height: 73.8)
                        .background(
                            RoundedRectangle(cornerRadius: 18, style: .continuous)
                                .fill((field == .reps || field == .effort) ? palette.accentSoft : palette.surface2.opacity(0.6))
                        )
                    }
                    .buttonStyle(.hevyPress)

                    // Right: Weight
                    Button {
                        Haptics.tick()
                        field = .weight
                        fresh = true
                    } label: {
                        HStack(spacing: 7.2) {
                            HStack(alignment: .firstTextBaseline, spacing: 2.7) {
                                Text(weightStr.isEmpty ? "0" : weightStr)
                                    .font(.system(size: weightStr.count > 4 ? 28 : 36, weight: .regular).monospacedDigit())
                                    .foregroundStyle(palette.text)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.7)
                                Text(unit.rawValue)
                                    .font(.system(size: 13.5))
                                    .foregroundStyle(palette.text2)
                            }
                            Spacer(minLength: 4)
                            VStack(spacing: 7.2) {
                                HStack(spacing: 7.2) {
                                    stepperIcon("minus") { bumpWeight(-steps.small) }
                                    Text(UnitFormat.fmtNum(steps.small))
                                        .font(.system(size: 10.8, weight: .semibold).monospacedDigit())
                                        .foregroundStyle(palette.text2)
                                        .frame(width: 19.8)
                                    stepperIcon("plus") { bumpWeight(steps.small) }
                                }
                                HStack(spacing: 7.2) {
                                    stepperIcon("minus") { bumpWeight(-steps.big) }
                                    Text(UnitFormat.fmtNum(steps.big))
                                        .font(.system(size: 10.8, weight: .semibold).monospacedDigit())
                                        .foregroundStyle(palette.text2)
                                        .frame(width: 19.8)
                                    stepperIcon("plus") { bumpWeight(steps.big) }
                                }
                            }
                        }
                        .padding(.horizontal, 12.6)
                        .frame(height: 73.8)
                        .background(
                            RoundedRectangle(cornerRadius: 18, style: .continuous)
                                .fill(field == .weight ? palette.accentSoft : palette.surface2.opacity(0.6))
                        )
                    }
                    .buttonStyle(.hevyPress)
                }

                // Action Chips Row (Label, Last Set, Now)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 7.2) {
                        Button {
                            Haptics.tick()
                            labelChoice = labelChoice.next
                        } label: {
                            Label(labelChoice.title, systemImage: "tag.fill")
                                .font(.system(size: 11.7, weight: .semibold))
                                .foregroundStyle(labelChoice == .normal ? palette.text : palette.accentText)
                                .padding(.horizontal, 10.8)
                                .padding(.vertical, 7.2)
                                .background(Capsule().fill(labelChoice == .normal ? palette.surface2 : palette.accentSoft))
                        }
                        .buttonStyle(.hevyPress)

                        if let prev = prevSet {
                            Button {
                                Haptics.tap()
                                applyPrefill(prev)
                            } label: {
                                Label("Last \(UnitFormat.fmtSet(prev, unit: unit))", systemImage: "clock.arrow.circlepath")
                                    .font(.system(size: 11.7, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                    .padding(.horizontal, 10.8)
                                    .padding(.vertical, 7.2)
                                    .background(Capsule().fill(palette.surface2))
                            }
                            .buttonStyle(.hevyPress)
                        }

                        Label("Now · \(UnitFormat.fmtTime(UnitFormat.nowMs()))", systemImage: "clock")
                            .font(.system(size: 11.7, weight: .medium))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 10.8)
                            .padding(.vertical, 7.2)
                            .background(Capsule().fill(palette.surface2.opacity(0.7)))
                    }
                }

                // Note + Accent Save Check Button
                HStack(spacing: 10.8) {
                    TextField("Add note", text: $note)
                        .font(.system(size: 14.4))
                        .foregroundStyle(palette.text)
                        .padding(.horizontal, 10.8)
                        .frame(height: 43.2)
                        .onChange(of: note) { _, v in
                            if v.count > 200 { note = String(v.prefix(200)) }
                        }

                    Button {
                        saveSet()
                    } label: {
                        Image(systemName: "checkmark")
                            .font(.system(size: 19.8, weight: .bold))
                            .foregroundStyle(palette.onAccent)
                            .frame(width: 133.2, height: 45)
                            .background(Capsule().fill(palette.accentColor))
                    }
                    .buttonStyle(.hevyPress)
                }

                // Bottom Input: EffortDial OR Custom 4x3 Numeric Keypad
                if field == .effort {
                    EffortDialView(value: effort, palette: palette) { lvl in
                        effort = lvl
                    }
                    .padding(.vertical, 3.6)
                } else {
                    customKeypad
                }
            }
            .padding(.horizontal, 12.6)
            .padding(.top, 16.2)
            .padding(.bottom, 9)
        }
        .onAppear {
            guard !initialized else { return }
            initialized = true
            let isFail = exercise?.isToFailure ?? false
            field = isFail ? .effort : .reps
            if let prev = prevSet {
                applyPrefill(prev)
            }
        }
    }

    private var customKeypad: some View {
        let keys: [[String]] = [
            ["1", "2", "3"],
            ["4", "5", "6"],
            ["7", "8", "9"],
            [".", "0", "del"],
        ]
        return VStack(spacing: 7.2) {
            ForEach(keys, id: \.self) { row in
                HStack(spacing: 7.2) {
                    ForEach(row, id: \.self) { key in
                        let isDotDisabled = key == "." && (field == .reps || weightStr.contains("."))
                        Button {
                            guard !isDotDisabled else { return }
                            Haptics.tick()
                            handleKey(key)
                        } label: {
                            Group {
                                if key == "del" {
                                    Image(systemName: "delete.left")
                                        .font(.system(size: 18, weight: .medium))
                                } else {
                                    Text(key)
                                        .font(.system(size: 21.6, weight: .regular))
                                }
                            }
                            .foregroundStyle(isDotDisabled ? palette.text3 : palette.text)
                            .frame(maxWidth: .infinity)
                            .frame(height: 45)
                            .background(RoundedRectangle(cornerRadius: 10.8, style: .continuous).fill(key == "." || key == "del" ? Color.clear : palette.surface2))
                        }
                        .buttonStyle(.hevyPress)
                        .disabled(isDotDisabled)
                    }
                }
            }
        }
    }

    private func stepperIcon(_ name: String, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.tick()
            action()
        } label: {
            Image(systemName: name)
                .font(.system(size: 12.6, weight: .bold))
                .foregroundStyle(palette.text)
                .frame(width: 21.6, height: 21.6)
        }
        .buttonStyle(.hevyPress)
    }

    private func applyPrefill(_ s: SetEntry) {
        repsStr = s.reps > 0 ? "\(s.reps)" : "10"
        let shown = UnitFormat.toShown(s.weight, unit: unit)
        weightStr = shown == floor(shown) ? "\(Int(shown))" : "\(shown)"
        effort = s.effort
        fresh = true
    }

    private func bumpReps(_ delta: Int) {
        let cur = Int(repsStr) ?? 0
        repsStr = "\(max(0, cur + delta))"
        fresh = false
    }

    private func bumpWeight(_ delta: Double) {
        let cur = Double(weightStr) ?? 0
        let next = max(0, ((cur + delta) * 10.0).rounded() / 10.0)
        weightStr = next == floor(next) ? "\(Int(next))" : "\(next)"
        fresh = false
    }

    private func handleKey(_ k: String) {
        if field == .reps {
            if k == "del" {
                repsStr = fresh ? "" : String(repsStr.dropLast())
                fresh = false
                return
            }
            if fresh {
                repsStr = k
                fresh = false
            } else if repsStr.count < 4 {
                repsStr = (repsStr == "0" ? "" : repsStr) + k
            }
        } else {
            if k == "del" {
                weightStr = fresh ? "" : String(weightStr.dropLast())
                fresh = false
                return
            }
            if fresh {
                weightStr = k == "." ? "0." : k
                fresh = false
            } else if weightStr.count < 6 {
                if k == "." {
                    if !weightStr.contains(".") { weightStr += "." }
                } else {
                    weightStr = (weightStr == "0" ? "" : weightStr) + k
                }
            }
        }
    }

    private func saveSet() {
        let isFail = exercise?.isToFailure ?? false
        let reps = Int(repsStr) ?? 0
        let shownWeight = Double(weightStr) ?? 0
        let weightKg = UnitFormat.fromShown(max(0, shownWeight), unit: unit)

        if isFail {
            guard let eff = effort else {
                field = .effort
                store.showToast("Pick how close to failure")
                return
            }
            let res = store.logSet(exerciseId: exerciseId, weight: weightKg, reps: 0, effort: eff)
            applyExtraMeta(sessionId: res.sessionId, setId: res.setId)
            Haptics.success()
            store.showToast("\(exercise?.name ?? "Set") · \(UnitFormat.fmtSet(weight: weightKg, reps: 0, effort: eff, unit: unit))")
            dismiss()
        } else {
            guard reps > 0 else {
                field = .reps
                store.showToast("Enter reps")
                return
            }
            let res = store.logSet(exerciseId: exerciseId, weight: weightKg, reps: reps, effort: nil)
            applyExtraMeta(sessionId: res.sessionId, setId: res.setId)
            Haptics.success()
            store.showToast("\(exercise?.name ?? "Set") · \(UnitFormat.fmtSet(weight: weightKg, reps: reps, effort: nil, unit: unit))")
            dismiss()
        }
    }

    private func applyExtraMeta(sessionId: String, setId: String) {
        let trimmedNote = note.trimmingCharacters(in: .whitespacesAndNewlines)
        guard labelChoice != .normal || !trimmedNote.isEmpty else { return }
        var patch = SetPatch()
        if !trimmedNote.isEmpty { patch.note = .some(trimmedNote) }
        switch labelChoice {
        case .normal: break
        case .warmup: patch.warmup = .some(true)
        case .drop: patch.tag = .some(.drop)
        case .failure: patch.tag = .some(.failure)
        }
        store.updateSet(sessionId: sessionId, setId: setId, patch: patch)
    }
}
