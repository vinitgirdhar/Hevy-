import SwiftUI

public struct ReorderWorkoutSheetView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    public var body: some View {
        let primaryCards: [SessionExercise] = (store.active?.exercises ?? []).filter { $0.supersetOf == nil }

        NavigationStack {
            ZStack {
                palette.halfSheetBg.ignoresSafeArea()

                List {
                    Section {
                        ForEach(primaryCards) { ex in
                            let model = store.exerciseMap[ex.exerciseId]
                            let done = ex.sets.filter(\.done).count
                            HStack(spacing: 10.8) {
                                if let model {
                                    ExerciseAnatomyThumb(exercise: model, model: store.profile.bodyModel, palette: palette, size: CGSize(width: 44, height: 50))
                                }
                                VStack(alignment: .leading, spacing: 1.8) {
                                    Text(model?.name ?? ex.exerciseId)
                                        .font(.system(size: 14.4, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                        .lineLimit(1)
                                    Text("\(done) of \(ex.sets.count) sets done")
                                        .font(.system(size: 11.7))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer()
                            }
                            .listRowBackground(palette.surface)
                        }
                        .onMove { source, dest in
                            Haptics.tick()
                            movePrimaryCards(primaryCards: primaryCards, from: source, to: dest)
                        }
                    } header: {
                        Text("Drag the handles to reorder")
                            .font(.system(size: 12.6))
                            .foregroundStyle(palette.text2)
                            .textCase(nil)
                    }
                }
                .listStyle(.insetGrouped)
                .environment(\.defaultMinListRowHeight, HevyMetrics.rowMinHeight)
                .scrollContentBackground(.hidden)
                .environment(\.editMode, .constant(.active))
                .safeAreaInset(edge: .bottom) {
                    AccentPillButton(title: "Done", palette: palette) {
                        dismiss()
                    }
                    .padding(.horizontal, 18)
                    .padding(.bottom, 10.8)
                }
            }
            .navigationTitle("Reorder exercises")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private func movePrimaryCards(primaryCards: [SessionExercise], from source: IndexSet, to dest: Int) {
        var reordered = primaryCards
        reordered.move(fromOffsets: source, toOffset: dest)
        store.updateActive { sess in
            let partners = sess.exercises.filter { $0.supersetOf != nil }
            var rebuilt: [SessionExercise] = []
            for card in reordered {
                rebuilt.append(card)
                rebuilt.append(contentsOf: partners.filter { $0.supersetOf == card.id })
            }
            sess.exercises = rebuilt
        }
    }
}
