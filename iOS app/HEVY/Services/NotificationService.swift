import Foundation
import UserNotifications

public actor NotificationService {
    public static let shared = NotificationService()

    private let restId = "hevy-rest-timer"
    private let liveId = "hevy-live-workout"
    private let reminderId = "hevy-workout-reminder"

    public func requestPermission() async {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        if settings.authorizationStatus == .notDetermined {
            _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        }
    }

    public func scheduleRestDone(endMs: Double, nextLine: String, hasNextSet: Bool, canQuickLog: Bool) async {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [restId])
        center.removeDeliveredNotifications(withIdentifiers: [restId])
        let seconds = (endMs - UnitFormat.nowMs()) / 1000.0
        guard seconds > 1 else { return }
        let content = UNMutableNotificationContent()
        content.title = hasNextSet ? "Rest over · next set" : "Rest over"
        content.body = nextLine
        content.sound = .default
        content.threadIdentifier = "hevy-workout"
        content.interruptionLevel = .active
        // Long-press / expand shows the log actions; tap opens the workout.
        content.categoryIdentifier = canQuickLog ? NotificationActions.restCategory : NotificationActions.restOpenCategory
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
        content.categoryIdentifier = NotificationActions.restCategory
        content.threadIdentifier = "hevy-workout"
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

    /// Nudge two days after the last workout, at 6 pm. Rescheduled every time the app goes to the
    /// background, so training in between always pushes it out. Nothing is scheduled before the first workout.
    public func scheduleWorkoutReminder(lastWorkoutMs: Double?, streak: Int) async {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [reminderId])
        guard let lastWorkoutMs else { return }
        let settings = await center.notificationSettings()
        guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else { return }

        let cal = Calendar.current
        let lastDay = cal.startOfDay(for: Date(timeIntervalSince1970: lastWorkoutMs / 1000))
        guard let day = cal.date(byAdding: .day, value: 2, to: lastDay),
              let fireAt = cal.date(bySettingHour: 18, minute: 0, second: 0, of: day),
              fireAt > Date() else { return }

        let content = UNMutableNotificationContent()
        content.title = "Time to train"
        content.body = streak > 0
            ? "Keep your \(streak)-week streak going. Your muscles have had two days to recover."
            : "Two days since your last workout. Your muscles are ready."
        content.sound = .default
        let parts = cal.dateComponents([.year, .month, .day, .hour, .minute], from: fireAt)
        let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
        try? await center.add(UNNotificationRequest(identifier: reminderId, content: content, trigger: trigger))
    }
}
