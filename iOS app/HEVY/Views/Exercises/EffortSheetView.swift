import SwiftUI

public struct EffortSheetView: View {
    @Environment(\.dismiss) private var dismiss
    public let request: EffortRequest
    public let palette: AppPalette

    @State private var selected: Int? = nil
    @State private var committed: Bool = false

    public var body: some View {
        ZStack {
            palette.halfSheetBg.ignoresSafeArea()

            VStack(spacing: 12.6) {
                Text(request.title)
                    .font(.system(size: 11.7, weight: .semibold))
                    .foregroundStyle(palette.text2)
                Text("How close to failure?")
                    .font(.system(size: 21.6, weight: .bold))
                    .foregroundStyle(palette.text)

                EffortDialView(value: selected ?? request.value, palette: palette) { lvl in
                    guard !committed else { return }
                    committed = true
                    selected = lvl
                    Haptics.success()
                    request.onPick(lvl)
                    Task {
                        try? await Task.sleep(nanoseconds: 340_000_000)
                        dismiss()
                    }
                }
            }
            .padding(21.6)
        }
    }
}
