import UIKit

@MainActor
public enum Haptics {
    private static let impactLight = UIImpactFeedbackGenerator(style: .light)
    private static let impactMedium = UIImpactFeedbackGenerator(style: .medium)
    private static let selection = UISelectionFeedbackGenerator()
    private static let notification = UINotificationFeedbackGenerator()
    private static var lastHaptic: TimeInterval = 0
    private static var lastTick: TimeInterval = 0

    /// Standard button / tap haptic (60ms throttle matching web `haptic()`).
    public static func tap() {
        let now = ProcessInfo.processInfo.systemUptime
        guard now - lastHaptic >= 0.06 else { return }
        lastHaptic = now
        impactLight.prepare()
        impactLight.impactOccurred()
    }

    /// Fine detent tick for dials, scrubbers, and sliders (28ms throttle matching web `tick()`).
    public static func tick() {
        let now = ProcessInfo.processInfo.systemUptime
        guard now - lastTick >= 0.028 else { return }
        lastTick = now
        selection.prepare()
        selection.selectionChanged()
    }

    public static func medium() {
        impactMedium.prepare()
        impactMedium.impactOccurred()
    }

    public static func success() {
        notification.prepare()
        notification.notificationOccurred(.success)
    }

    public static func warning() {
        notification.prepare()
        notification.notificationOccurred(.warning)
    }
}
