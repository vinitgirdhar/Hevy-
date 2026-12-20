import SwiftUI

public struct FormSheetView: View {
    @Environment(AppStore.self) private var store
    public let exerciseId: String
    public let palette: AppPalette

    public var body: some View {
        ZStack {
            palette.halfSheetBg.ignoresSafeArea()

            if let ex = store.exerciseMap[exerciseId] {
                let cues = ExerciseCatalog.shared.cues(for: ex.id)
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(ex.name)
                                .font(.system(size: 24, weight: .heavy))
                                .foregroundStyle(palette.text)
                            Text(ex.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", "))
                                .font(.system(size: 14, weight: .medium))
                                .foregroundStyle(palette.text2)
                        }
                        .padding(.top, 8)

                        ExerciseMediaView(exerciseId: ex.id, palette: palette, height: 220)

                        if !cues.isEmpty {
                            VStack(alignment: .leading, spacing: 12) {
                                ForEach(Array(cues.enumerated()), id: \.offset) { idx, cue in
                                    HStack(alignment: .top, spacing: 12) {
                                        Text("\(idx + 1)")
                                            .font(.system(size: 13, weight: .heavy).monospacedDigit())
                                            .foregroundStyle(palette.onAccent)
                                            .frame(width: 24, height: 24)
                                            .background(Circle().fill(palette.accentColor))
                                        Text(markdownCue(cue))
                                            .font(.system(size: 15))
                                            .foregroundStyle(palette.text)
                                    }
                                }
                            }
                            .hevyCard(palette)
                        }
                    }
                    .padding(20)
                }
            }
        }
    }

    private func markdownCue(_ raw: String) -> AttributedString {
        (try? AttributedString(markdown: raw)) ?? AttributedString(raw)
    }
}
