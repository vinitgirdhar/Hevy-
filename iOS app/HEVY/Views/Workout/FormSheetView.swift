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
                    VStack(alignment: .leading, spacing: 14.4) {
                        VStack(alignment: .leading, spacing: 3.6) {
                            Text(ex.name)
                                .hevyFont(21.6, weight: .heavy)
                                .foregroundStyle(palette.text)
                            Text(ex.primary.map { MuscleCatalog.profile($0).name }.joined(separator: ", "))
                                .hevyFont(12.6, weight: .medium)
                                .foregroundStyle(palette.text2)
                        }
                        .padding(.top, 7.2)

                        ExerciseMediaView(exerciseId: ex.id, palette: palette, height: 220)

                        if !cues.isEmpty {
                            VStack(alignment: .leading, spacing: 10.8) {
                                ForEach(Array(cues.enumerated()), id: \.offset) { idx, cue in
                                    HStack(alignment: .top, spacing: 10.8) {
                                        Text("\(idx + 1)")
                                            .hevyFont(11.7, weight: .heavy, mono: true)
                                            .foregroundStyle(palette.onAccent)
                                            .frame(width: 21.6, height: 21.6)
                                            .background(Circle().fill(palette.accentColor))
                                        Text(markdownCue(cue))
                                            .hevyFont(13.5)
                                            .foregroundStyle(palette.text)
                                    }
                                }
                            }
                            .hevyCard(palette)
                        }
                    }
                    .padding(18)
                }
            }
        }
    }

    private func markdownCue(_ raw: String) -> AttributedString {
        (try? AttributedString(markdown: raw)) ?? AttributedString(raw)
    }
}
