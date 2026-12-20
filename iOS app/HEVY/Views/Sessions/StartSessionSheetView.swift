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
                VStack(alignment: .leading, spacing: 14.4) {
                    Text("Start a session")
                        .font(.system(size: 21.6, weight: .bold))
                        .foregroundStyle(palette.text)
                        .padding(.top, 7.2)

                    VStack(spacing: 0) {
                        Button {
                            // clearAllAndGo dismisses and opens the logger once the sheet is gone
                            router.startRoutineFlow(routineId: nil, store: store)
                        } label: {
                            HStack(spacing: 12.6) {
                                SettingsTileIcon(systemName: "play.fill", color: TileColor.green, size: 30.6)
                                VStack(alignment: .leading, spacing: 1.8) {
                                    Text("Empty workout")
                                        .font(.system(size: 15.3, weight: .semibold))
                                        .foregroundStyle(palette.text)
                                    Text("Add exercises as you go")
                                        .font(.system(size: 11.7))
                                        .foregroundStyle(palette.text2)
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 11.7, weight: .semibold))
                                    .foregroundStyle(palette.text3)
                            }
                            .padding(12.6)
                        }
                        .buttonStyle(.hevyPress)

                        ForEach(store.routines) { r in
                            let sets = r.exercises.reduce(0) { $0 + $1.sets }
                            Divider().overlay(palette.sep)
                            Button {
                                // clearAllAndGo dismisses and opens the logger once the sheet is gone
                                router.startRoutineFlow(routineId: r.id, store: store)
                            } label: {
                                HStack(spacing: 12.6) {
                                    RoutineGlyphTile(routine: r, size: 30.6)
                                    VStack(alignment: .leading, spacing: 1.8) {
                                        Text(r.name)
                                            .font(.system(size: 15.3, weight: .semibold))
                                            .foregroundStyle(palette.text)
                                        Text("\(UnitFormat.plural(r.exercises.count, "exercise")) · \(UnitFormat.plural(sets, "set"))")
                                            .font(.system(size: 11.7))
                                            .foregroundStyle(palette.text2)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 11.7, weight: .semibold))
                                        .foregroundStyle(palette.text3)
                                }
                                .padding(12.6)
                            }
                            .buttonStyle(.hevyPress)
                        }
                    }
                    .hevyGroup(palette)
                }
                .padding(18)
            }
        }
    }
}
