import Foundation

public struct ImportedPlanExercise: Hashable, Sendable {
    public let name: String
    public let sets: Int
    public let reps: Int
}

public struct ImportedPlanDay: Hashable, Sendable {
    public let name: String
    public let exercises: [ImportedPlanExercise]
}

public struct ImportedAIPlan: Hashable, Sendable {
    public let name: String
    public let days: [ImportedPlanDay]
}

public struct ResolvedPlanExercise: Hashable, Sendable {
    public let plan: ImportedPlanExercise
    public let exercise: Exercise
    public let isNew: Bool
}

public enum PlanImportService {
    public static let planFormatInstructions = """
    FORMAT FOR THE APP — after your explanation, end your reply with the program in exactly this form so I can import it into my app. One code block, valid JSON, nothing after it:
    ```hevy-plan
    {
      "name": "Short program name",
      "days": [
        {
          "name": "Push A",
          "exercises": [
            { "name": "Bench Press", "sets": 4, "reps": 8 },
            { "name": "Incline Dumbbell Press", "sets": 3, "reps": 10 }
          ]
        }
      ]
    }
    ```
    Rules: one entry per training day (no rest days), common gym exercise names (equipment first, e.g. "Cable Lateral Raise", "Dumbbell Romanian Deadlift"), sets 1–10, reps a single whole number (use the top of a range), max 12 exercises per day.
    """

    private static let awaitingKey = "hevy-awaiting-plan"
    private static let snoozedKey = "hevy-plan-snoozed"
    private static let palette: [RoutineColor] = [.blue, .green, .orange, .purple, .pink, .teal, .yellow]

    public static func awaitPlan() {
        UserDefaults.standard.set(UnitFormat.nowMs(), forKey: awaitingKey)
        UserDefaults.standard.removeObject(forKey: snoozedKey)
    }

    public static func clearAwaitingPlan() {
        UserDefaults.standard.removeObject(forKey: awaitingKey)
        UserDefaults.standard.removeObject(forKey: snoozedKey)
    }

    public static func snoozePlan() {
        UserDefaults.standard.set(UnitFormat.nowMs(), forKey: snoozedKey)
    }

    public static func isAwaitingPlan() -> Bool {
        let awaiting = UserDefaults.standard.double(forKey: awaitingKey)
        guard awaiting > 0 else { return false }
        return UnitFormat.nowMs() - awaiting < RecoveryEngine.dayMs
    }

    public static func shouldOfferPlan() -> Bool {
        let awaiting = UserDefaults.standard.double(forKey: awaitingKey)
        guard awaiting > 0 else { return false }
        let now = UnitFormat.nowMs()
        let snoozed = UserDefaults.standard.double(forKey: snoozedKey)
        return (now - awaiting < RecoveryEngine.dayMs) && (now - awaiting > 4000) && (snoozed < awaiting)
    }

    private static func clampInt(_ value: Any?, lo: Int, hi: Int, fallback: Int) -> Int {
        if let n = value as? Int {
            return min(hi, max(lo, n))
        }
        if let d = value as? Double {
            return min(hi, max(lo, Int(d.rounded())))
        }
        if let s = value as? String {
            if let re = try? NSRegularExpression(pattern: #"\d+"#) {
                let matches = re.matches(in: s, range: NSRange(s.startIndex..., in: s))
                if let last = matches.last, let r = Range(last.range, in: s), let v = Int(s[r]) {
                    return min(hi, max(lo, v))
                }
            }
        }
        return fallback
    }

    public static func extractPlan(from text: String) throws -> ImportedAIPlan {
        var jsonCandidate: String?

        if let re = try? NSRegularExpression(pattern: #"```(?:hevy-plan|json)?\s*([\s\S]*?)```"#, options: [.caseInsensitive]) {
            let matches = re.matches(in: text, range: NSRange(text.startIndex..., in: text))
            for m in matches.reversed() {
                if m.numberOfRanges > 1, let r = Range(m.range(at: 1), in: text) {
                    let block = String(text[r])
                    if block.contains("\"days\"") {
                        jsonCandidate = block
                        break
                    }
                }
            }
        }

        if jsonCandidate == nil, let start = text.firstIndex(of: "{"), let end = text.lastIndex(of: "}"), start < end {
            jsonCandidate = String(text[start...end])
        }

        guard var raw = jsonCandidate else {
            throw ImportError.message("Couldn’t find a workout plan block in that text. Copy the AI’s full reply including the code block.")
        }

        raw = raw
            .replacingOccurrences(of: "“", with: "\"")
            .replacingOccurrences(of: "”", with: "\"")
            .replacingOccurrences(of: "‘", with: "'")
            .replacingOccurrences(of: "’", with: "'")
            .replacingOccurrences(of: #",\s*([}\]])"#, with: "$1", options: .regularExpression)

        guard let data = raw.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rawDays = obj["days"] as? [[String: Any]] else {
            throw ImportError.message("The plan JSON wasn’t valid. Ask the AI to resend just the hevy-plan block.")
        }

        let planNameRaw = (obj["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let planName = planNameRaw.isEmpty ? "AI plan" : String(planNameRaw.prefix(40))

        var days: [ImportedPlanDay] = []
        for (i, dObj) in rawDays.prefix(7).enumerated() {
            let dayNameRaw = (dObj["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let dayName = dayNameRaw.isEmpty ? "Day \(i + 1)" : String(dayNameRaw.prefix(40))
            let rawExs = (dObj["exercises"] as? [[String: Any]] ?? []).prefix(12)
            var exs: [ImportedPlanExercise] = []
            for eObj in rawExs {
                let eNameRaw = (eObj["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                guard !eNameRaw.isEmpty else { continue }
                let sets = clampInt(eObj["sets"], lo: 1, hi: 10, fallback: 3)
                let reps = clampInt(eObj["reps"], lo: 1, hi: 50, fallback: 10)
                exs.append(ImportedPlanExercise(name: String(eNameRaw.prefix(50)), sets: sets, reps: reps))
            }
            if !exs.isEmpty {
                days.append(ImportedPlanDay(name: dayName, exercises: exs))
            }
        }

        guard !days.isEmpty else {
            throw ImportError.message("The plan didn’t contain any training days with exercises.")
        }
        return ImportedAIPlan(name: planName, days: days)
    }

    public static func resolveExercises(plan: ImportedAIPlan, library: [Exercise]) -> [[ResolvedPlanExercise]] {
        var byLower: [String: Exercise] = [:]
        var bySing: [String: Exercise] = [:]
        for e in library {
            let k = e.name.lowercased()
            if byLower[k] == nil { byLower[k] = e }
            let ks = k.hasSuffix("s") ? String(k.dropLast()) : k
            if bySing[ks] == nil { bySing[ks] = e }
        }
        var made: [String: Exercise] = [:]

        return plan.days.map { day in
            day.exercises.map { p in
                let key = p.name.lowercased()
                let sing = key.hasSuffix("s") ? String(key.dropLast()) : key
                if let hit = byLower[key] ?? bySing[sing] {
                    return ResolvedPlanExercise(plan: p, exercise: hit, isNew: false)
                }
                let g = GuessExerciseEngine.guessExercise(name: p.name, library: library)
                if let like = g.like, let hit = byLower[like.lowercased()] {
                    return ResolvedPlanExercise(plan: p, exercise: hit, isNew: false)
                }
                if let existing = made[key] {
                    return ResolvedPlanExercise(plan: p, exercise: existing, isNew: true)
                }
                let created = Exercise(
                    id: UnitFormat.uid(),
                    name: p.name,
                    primary: g.primary,
                    secondary: g.secondary,
                    equipment: g.equipment,
                    custom: true
                )
                made[key] = created
                return ResolvedPlanExercise(plan: p, exercise: created, isNew: true)
            }
        }
    }

    public static func toRoutines(plan: ImportedAIPlan, resolved: [[ResolvedPlanExercise]]) -> [Routine] {
        plan.days.enumerated().map { i, day in
            let isGenericDay = day.name.range(of: #"^day \d+$"#, options: [.regularExpression, .caseInsensitive]) != nil
            let rName = isGenericDay ? "\(plan.name) · \(day.name)" : day.name
            let items = (i < resolved.count ? resolved[i] : []).map { r in
                RoutineExercise(exerciseId: r.exercise.id, sets: r.plan.sets, reps: r.plan.reps)
            }
            return Routine(
                id: UnitFormat.uid(),
                name: rName,
                color: palette[i % palette.count],
                icon: RoutineIconName.dumbbell.rawValue,
                exercises: items
            )
        }
    }
}
