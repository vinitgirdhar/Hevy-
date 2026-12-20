import SwiftUI
import WidgetKit

@main
struct WorkoutWidgetsBundle: WidgetBundle {
    var body: some Widget {
        WorkoutLiveActivity()
        StreakWidget()
        TodayWidget()
        RecoveryWidget()
        QuickStartWidget()
        WeeklyGoalWidget()
        RoutinesWidget()
        LastWorkoutWidget()
    }
}
