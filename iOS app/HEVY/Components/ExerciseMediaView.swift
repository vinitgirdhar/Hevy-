import SwiftUI
import UIKit

/// 3:2 rounded card crossfading between the bundled start (`-0.webp`) and end (`-1.webp`) demo frames every 1.4s.
public struct ExerciseMediaView: View {
    public let exerciseId: String
    public let palette: AppPalette
    public var height: CGFloat = 210

    @State private var frame0: UIImage? = nil
    @State private var frame1: UIImage? = nil
    @State private var showSecond: Bool = false

    public init(exerciseId: String, palette: AppPalette, height: CGFloat = 210) {
        self.exerciseId = exerciseId
        self.palette = palette
        self.height = height
    }

    public var body: some View {
        if ExerciseCatalog.shared.hasImage(for: exerciseId) {
            ZStack {
                RoundedRectangle(cornerRadius: 21.6, style: .continuous)
                    .fill(palette.surface2)

                if let img0 = frame0 {
                    Image(uiImage: img0)
                        .resizable()
                        .scaledToFill()
                        .opacity(showSecond && frame1 != nil ? 0 : 1)
                        .animation(.easeInOut(duration: 0.45), value: showSecond)
                }
                if let img1 = frame1 {
                    Image(uiImage: img1)
                        .resizable()
                        .scaledToFill()
                        .opacity(showSecond ? 1 : 0)
                        .animation(.easeInOut(duration: 0.45), value: showSecond)
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: height)
            .clipShape(RoundedRectangle(cornerRadius: 21.6, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 21.6, style: .continuous)
                    .strokeBorder(palette.sep, lineWidth: 0.5)
            )
            .task(id: exerciseId) {
                let id = exerciseId
                let loaded = await Task.detached(priority: .userInitiated) {
                    (ExerciseCatalog.shared.loadImage(for: id, frame: 0), ExerciseCatalog.shared.loadImage(for: id, frame: 1))
                }.value
                frame0 = loaded.0
                frame1 = loaded.1
                guard loaded.0 != nil && loaded.1 != nil else { return }
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 1_400_000_000)
                    guard !Task.isCancelled else { break }
                    showSecond.toggle()
                }
            }
        }
    }
}
