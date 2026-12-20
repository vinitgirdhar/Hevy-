import PhotosUI
import SwiftUI
import UIKit

public struct AccountView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    @State private var username: String = ""
    @State private var photoItem: PhotosPickerItem? = nil
    @State private var initialized: Bool = false

    public var body: some View {
        ZStack {
            BackdropBackgroundView(palette: palette)

            ScrollView {
                VStack(spacing: 19.8) {
                    VStack(spacing: 10.8) {
                        PhotosPicker(selection: $photoItem, matching: .images) {
                            ZStack(alignment: .bottomTrailing) {
                                AvatarCircleView(profile: store.profile, palette: palette, size: 100.8)
                                ZStack {
                                    Circle()
                                        .fill(palette.accentColor)
                                        .frame(width: 30.6, height: 30.6)
                                    Image(systemName: "camera.fill")
                                        .font(.system(size: 13.5, weight: .bold)) // PhotosPicker label is nonisolated; hevyFont is MainActor
                                        .foregroundStyle(palette.onAccent)
                                }
                                .overlay(Circle().strokeBorder(palette.bg, lineWidth: 3))
                            }
                        }
                        .buttonStyle(.hevyPress)

                        if store.profile.avatar != nil {
                            Button("Remove photo") {
                                Haptics.tap()
                                store.updateProfile { $0.avatar = nil }
                            }
                            .hevyFont(12.6, weight: .semibold)
                            .foregroundStyle(palette.bad)
                        }
                    }
                    .padding(.top, 10.8)

                    VStack(alignment: .leading, spacing: 7.2) {
                        Text("Username")
                            .hevyFont(12.6, weight: .semibold)
                            .foregroundStyle(palette.text2)
                        TextField("Athlete", text: $username)
                            .hevyFont(16.2, weight: .semibold)
                            .foregroundStyle(palette.text)
                            .padding(12.6)
                            .background(RoundedRectangle(cornerRadius: 12.6, style: .continuous).fill(palette.surface2))
                            .onChange(of: username) { _, v in
                                if v.count > 32 { username = String(v.prefix(32)) }
                            }
                    }
                    .hevyCard(palette)

                    Text("Your profile lives on your phone and is synced privately to your backup when cloud sync is active.")
                        .hevyFont(11.7)
                        .foregroundStyle(palette.text2)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 16)
                }
                .padding(16)
            }
        }
        .navigationTitle("Account")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Save") { save() }
                    .fontWeight(.bold)
                    .foregroundStyle(palette.accentText)
            }
        }
        .onAppear {
            guard !initialized else { return }
            initialized = true
            username = store.profile.name
        }
        .onChange(of: photoItem) { _, item in
            guard let item else { return }
            Task { await processPhoto(item) }
        }
    }

    private func save() {
        let trimmed = username.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            store.showToast("Username can’t be empty")
            return
        }
        store.updateProfile { $0.name = String(trimmed.prefix(32)) }
        Haptics.success()
        store.showToast("Profile updated")
        dismiss()
    }

    private func processPhoto(_ item: PhotosPickerItem) async {
        do {
            guard let data = try await item.loadTransferable(type: Data.self),
                  let image = UIImage(data: data) else {
                store.showToast("Could not read that photo")
                return
            }
            let cropped = centerCropSquare(image: image, target: 256)
            guard let jpeg = cropped.jpegData(compressionQuality: 0.85) else { return }
            let dataUrl = "data:image/jpeg;base64,\(jpeg.base64EncodedString())"
            store.updateProfile { $0.avatar = dataUrl }
            Haptics.success()
        } catch {
            store.showToast("Could not load photo")
        }
    }

    private func centerCropSquare(image: UIImage, target: CGFloat) -> UIImage {
        let side = min(image.size.width, image.size.height)
        let origin = CGPoint(x: (image.size.width - side) / 2, y: (image.size.height - side) / 2)
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: target, height: target))
        return renderer.image { _ in
            let scale = target / side
            let drawRect = CGRect(
                x: -origin.x * scale,
                y: -origin.y * scale,
                width: image.size.width * scale,
                height: image.size.height * scale
            )
            image.draw(in: drawRect)
        }
    }
}
