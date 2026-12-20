import SwiftUI

public struct StartSessionSheetView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    public var body: some View {
        ZStack {
            palette.halfSheetBg.ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Start a session")
                        .font(.system(size: 24, weight: .bold))
                        .foregroundStyle(palette.text)
                        .padding(.top, 8)

                    VStack(spacing: 0) {
                        Button {
                            dismiss()
                            router.startRoutineFlow(routineId: nil, store: store)
                        } label: {
                            HStack(spacing: 14) {
                                SettingsTileIcon(systemName: "play.fill", color: TileColor.green, size: 34)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Empty workout")
                                        .font(.system(size: 17, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                    Text("Add exercises as you go")
                                        .font(.system(size: 13))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(palette.text3)
                            }
                            .padding(14)
                        }
                        .buttonStyle(.plain)

                        ForEach(store.routines) { r in
                            let sets = r.exercises.reduce(0) { $0 + $1.sets }
                            Divider().overlay(palette.sep)
                            Button {
                                dismiss()
                                router.startRoutineFlow(routineId: r.id, store: store)
                            } label: {
                                HStack(spacing: 14) {
                                    RoutineGlyphTile(routine: r, size: 34)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(r.name)
                                            .font(.system(size: 17, weight: .semibold))
                                            .foregroundStyle(palette.text)
                                        Text("\(UnitFormat.plural(r.exercises.count, "exercise")) · \(UnitFormat.plural(sets, "set"))")
                                            .font(.system(size: 13))
                                            .foregroundStyle(palette.text2)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 13, weight: .semibold))
                                        .foregroundStyle(palette.text3)
                                }
                                .padding(14)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .hevyGroup(palette)
                }
                .padding(20)
            }
        }
    }
}
