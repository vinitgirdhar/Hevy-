import Foundation
import UserNotifications

public actor NotificationService {
    public static let shared = NotificationService()

    private let restId = "hevy-rest-timer"
    private let liveId = "hevy-live-workout"

    public func requestPermission() async {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        if settings.authorizationStatus == .notDetermined {
            _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        }
    }

    public func scheduleRestDone(endMs: Double) async {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [restId])
        let seconds = (endMs - UnitFormat.nowMs()) / 1000.0
        guard seconds > 1 else { return }
        let content = UNMutableNotificationContent()
        content.title = "Rest over"
        content.body = "Time for your next set."
        content.sound = .default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
        let req = UNNotificationRequest(identifier: restId, content: content, trigger: trigger)
        try? await center.add(req)
    }

    public func cancelRestTimer() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [restId])
        center.removeDeliveredNotifications(withIdentifiers: [restId])
    }

    public func scheduleLiveWorkoutBanner(session: Session, exercises: [String: Exercise]) async {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [liveId])
        let total = session.exercises.reduce(0) { $0 + $1.sets.count }
        let done = session.exercises.reduce(0) { $0 + $1.sets.filter(\.done).count }
        let line1 = "Started \(UnitFormat.fmtTime(session.startedAt)) · \(done) of \(total) sets done"
        var line2 = ""
        let now = UnitFormat.nowMs()
        if let restEnd = session.restEnd, restEnd > now {
            line2 = "Rest ends \(UnitFormat.fmtTime(restEnd))"
        } else {
            outer: for ex in session.exercises {
                for (i, st) in ex.sets.enumerated() where !st.done {
                    let name = exercises[ex.exerciseId]?.name ?? "Exercise"
                    line2 = "Next: \(name) · set \(i + 1) of \(ex.sets.count)"
                    break outer
                }
            }
        }
        let content = UNMutableNotificationContent()
        content.title = "\(session.name) · in progress"
        content.body = line2.isEmpty ? line1 : "\(line1)\n\(line2)"
        content.sound = nil
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 2.0, repeats: false)
        let req = UNNotificationRequest(identifier: liveId, content: content, trigger: trigger)
        try? await center.add(req)
    }

    public func clearLiveWorkoutBanner() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [liveId])
        center.removeDeliveredNotifications(withIdentifiers: [liveId])
    }
}
