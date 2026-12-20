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

            VStack(spacing: 14) {
                // Split Values Row (matching screenshot 07-record-set.png)
                HStack(spacing: 10) {
                    // Left: Reps or Effort
                    Button {
                        Haptics.tick()
                        field = isToFailure ? .effort : .reps
                        fresh = true
                    } label: {
                        HStack(spacing: 8) {
                            if isToFailure {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(effort.map { "\($0)/5" } ?? "–")
                                        .font(.system(size: 32, weight: .regular).monospacedDigit())
                                        .foregroundStyle(palette.text)
                                    Text(effort.map { EffortCatalog.meta($0).label } ?? "Effort")
                                        .font(.system(size: 13))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer()
                            } else {
                                HStack(alignment: .firstTextBaseline, spacing: 4) {
                                    Text(repsStr.isEmpty ? "0" : repsStr)
                                        .font(.system(size: repsStr.count > 3 ? 30 : 38, weight: .regular).monospacedDigit())
                                        .foregroundStyle(palette.text)
                                    Text("rep")
                                        .font(.system(size: 15))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer(minLength: 4)
                                HStack(spacing: 10) {
                                    stepperIcon("minus") { bumpReps(-1) }
                                    stepperIcon("plus") { bumpReps(1) }
                                }
                            }
                        }
                        .padding(.horizontal, 14)
                        .frame(height: 82)
                        .background(
                            RoundedRectangle(cornerRadius: 20, style: .continuous)
                                .fill((field == .reps || field == .effort) ? palette.accentSoft : palette.surface2.opacity(0.6))
                        )
                    }
                    .buttonStyle(.plain)

                    // Right: Weight
                    Button {
                        Haptics.tick()
                        field = .weight
                        fresh = true
                    } label: {
                        HStack(spacing: 8) {
                            HStack(alignment: .firstTextBaseline, spacing: 3) {
                                Text(weightStr.isEmpty ? "0" : weightStr)
                                    .font(.system(size: weightStr.count > 4 ? 28 : 36, weight: .regular).monospacedDigit())
                                    .foregroundStyle(palette.text)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.7)
                                Text(unit.rawValue)
                                    .font(.system(size: 15))
                                    .foregroundStyle(palette.text2)
                            }
                            Spacer(minLength: 4)
                            VStack(spacing: 8) {
                                HStack(spacing: 8) {
                                    stepperIcon("minus") { bumpWeight(-steps.small) }
                                    Text(UnitFormat.fmtNum(steps.small))
                                        .font(.system(size: 12, weight: .semibold).monospacedDigit())
                                        .foregroundStyle(palette.text2)
                                        .frame(width: 22)
                                    stepperIcon("plus") { bumpWeight(steps.small) }
                                }
                                HStack(spacing: 8) {
                                    stepperIcon("minus") { bumpWeight(-steps.big) }
                                    Text(UnitFormat.fmtNum(steps.big))
                                        .font(.system(size: 12, weight: .semibold).monospacedDigit())
                                        .foregroundStyle(palette.text2)
                                        .frame(width: 22)
                                    stepperIcon("plus") { bumpWeight(steps.big) }
                                }
                            }
                        }
                        .padding(.horizontal, 14)
                        .frame(height: 82)
                        .background(
                            RoundedRectangle(cornerRadius: 20, style: .continuous)
                                .fill(field == .weight ? palette.accentSoft : palette.surface2.opacity(0.6))
                        )
                    }
                    .buttonStyle(.plain)
                }

                // Action Chips Row (Label, Last Set, Now)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Button {
                            Haptics.tick()
                            labelChoice = labelChoice.next
                        } label: {
                            Label(labelChoice.title, systemImage: "tag.fill")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(labelChoice == .normal ? palette.text : palette.accentText)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(Capsule().fill(labelChoice == .normal ? palette.surface2 : palette.accentSoft))
                        }
                        .buttonStyle(.plain)

                        if let prev = prevSet {
                            Button {
                                Haptics.tap()
                                applyPrefill(prev)
                            } label: {
                                Label("Last \(UnitFormat.fmtSet(prev, unit: unit))", systemImage: "clock.arrow.circlepath")
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 8)
                                    .background(Capsule().fill(palette.surface2))
                            }
                            .buttonStyle(.plain)
                        }

                        Label("Now · \(UnitFormat.fmtTime(UnitFormat.nowMs()))", systemImage: "clock")
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(palette.text2)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(Capsule().fill(palette.surface2.opacity(0.7)))
                    }
                }

                // Note + Accent Save Check Button
                HStack(spacing: 12) {
                    TextField("Add note", text: $note)
                        .font(.system(size: 16))
                        .foregroundStyle(palette.text)
                        .padding(.horizontal, 12)
                        .frame(height: 48)
                        .onChange(of: note) { _, v in
                            if v.count > 200 { note = String(v.prefix(200)) }
                        }

                    Button {
                        saveSet()
                    } label: {
                        Image(systemName: "checkmark")
                            .font(.system(size: 22, weight: .bold))
                            .foregroundStyle(palette.onAccent)
                            .frame(width: 148, height: 50)
                            .background(Capsule().fill(palette.accentColor))
                    }
                    .buttonStyle(.plain)
                }

                // Bottom Input: EffortDial OR Custom 4x3 Numeric Keypad
                if field == .effort {
                    EffortDialView(value: effort, palette: palette) { lvl in
                        effort = lvl
                    }
                    .padding(.vertical, 4)
                } else {
                    customKeypad
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 18)
            .padding(.bottom, 10)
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
        return VStack(spacing: 8) {
            ForEach(keys, id: \.self) { row in
                HStack(spacing: 8) {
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
                                        .font(.system(size: 20, weight: .medium))
                                } else {
                                    Text(key)
                                        .font(.system(size: 24, weight: .regular))
                                }
                            }
                            .foregroundStyle(isDotDisabled ? palette.text3 : palette.text)
                            .frame(maxWidth: .infinity)
                            .frame(height: 50)
                            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(key == "." || key == "del" ? Color.clear : palette.surface2))
                        }
                        .buttonStyle(.plain)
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
                .font(.system(size: 14, weight: .bold))
                .foregroundStyle(palette.text)
                .frame(width: 24, height: 24)
        }
        .buttonStyle(.plain)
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
