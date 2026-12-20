import Foundation
import UIKit

public enum DataExporter {
    public struct BackupEnvelope: Codable, Sendable {
        public let profile: Profile
        public let exercises: [Exercise]
        public let routines: [Routine]
        public let sessions: [Session]
        public let exportedAt: String
        public let version: Int
    }

    public static func exportBackupJSON(_ data: AppData) throws -> (filename: String, content: Data) {
        let env = BackupEnvelope(
            profile: data.profile,
            exercises: data.exercises,
            routines: data.routines,
            sessions: data.sessions,
            exportedAt: ISO8601DateFormatter().string(from: Date()),
            version: 1
        )
        let enc = JSONEncoder()
        enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        let bytes = try enc.encode(env)
        let dateStr = UnitFormat.fmtDate(UnitFormat.nowMs(), style: .isoDay)
        return ("hevy-backup-\(dateStr).json", bytes)
    }

    public static func parseBackupJSON(_ data: Data) throws -> AppData {
        let dec = JSONDecoder()
        let decoded = try dec.decode(AppData.self, from: data)
        return decoded
    }

    private static func csvEscape(_ s: String) -> String {
        if s.contains(",") || s.contains("\"") || s.contains("\n") {
            return "\"\(s.replacingOccurrences(of: "\"", with: "\"\""))\""
        }
        return s
    }

    public static func exportSessionsCSV(
        sessions: [Session],
        exercises: [Exercise],
        unit: WeightUnit,
        includeWarmups: Bool = true
    ) -> (filename: String, content: Data) {
        let byId = Dictionary(uniqueKeysWithValues: exercises.map { ($0.id, $0.name) })
        let sorted = sessions.sorted { $0.startedAt < $1.startedAt }
        let isoFmt = ISO8601DateFormatter()

        var lines: [String] = [
            "date,session,exercise,set,warmup,weight_\(unit.rawValue),reps,effort_1to5,completed_at,duration_min",
        ]

        for s in sorted {
            let dateStr = UnitFormat.fmtDate(s.startedAt, style: .isoDay)
            let dur = s.endedAt.map { String(Int((($0 - s.startedAt) / 60_000.0).rounded())) } ?? ""
            for ex in s.exercises {
                let exName = byId[ex.exerciseId] ?? ex.exerciseId
                let sets = ex.sets.filter { $0.done && (includeWarmups || !$0.isWarmup) }
                for (i, st) in sets.enumerated() {
                    let shownW = unit == .lb ? (st.weight * UnitFormat.lbPerKg * 10.0).rounded() / 10.0 : st.weight
                    let wStr = shownW == floor(shownW) ? String(Int(shownW)) : String(shownW)
                    let effStr = st.effort.map(String.init) ?? ""
                    let compStr = st.completedAt.map { isoFmt.string(from: Date(timeIntervalSince1970: $0 / 1000.0)) } ?? ""
                    let cols = [
                        dateStr,
                        s.name,
                        exName,
                        String(i + 1),
                        st.isWarmup ? "yes" : "no",
                        wStr,
                        String(st.reps),
                        effStr,
                        compStr,
                        dur,
                    ]
                    lines.append(cols.map(csvEscape).joined(separator: ","))
                }
            }
        }
        let today = UnitFormat.fmtDate(UnitFormat.nowMs(), style: .isoDay)
        return ("hevy-sessions-\(today).csv", Data(lines.joined(separator: "\n").utf8))
    }

    // MARK: - AI Coach Prompt Builder

    public static let defaultAIAsk = "Analyse progress, weak points, recovery and volume balance, then give me a concrete plan for next week with sets, reps and target weights."

    public static func buildAIPrompt(data d: AppData, days: Int, ask: String = defaultAIAsk) -> String {
        let now = UnitFormat.nowMs()
        let cutoff = now - Double(days) * RecoveryEngine.dayMs
        let recent = d.sessions.filter { $0.startedAt >= cutoff }.sorted { $0.startedAt < $1.startedAt }
        let exMap = Dictionary(uniqueKeysWithValues: d.exercises.map { ($0.id, $0) })
        let muscles = RecoveryEngine.analyzeMuscles(sessions: d.sessions, exercises: exMap, at: now, profile: RecoveryProfile.from(d.profile))
        let streak = StatsEngine.weeklyStreak(d.sessions, goal: d.profile.weeklyGoal, now: now)
        let total = StatsEngine.summarize(recent)

        let p = d.profile
        var whoParts: [String] = []
        if let age = p.age { whoParts.append("\(age) y") }
        whoParts.append(p.bodyModel.rawValue)
        if let wk = p.weightKg { whoParts.append("\(UnitFormat.fmtNum(wk)) kg body weight") }
        if let xp = p.experience { whoParts.append(xp.rawValue) }
        if let g = p.goal { whoParts.append("goal: \(g == .muscle ? "build muscle" : g.rawValue)") }
        let who = whoParts.isEmpty ? "no profile details" : whoParts.joined(separator: " · ")

        let recoveryLine = muscles.map { "\($0.name) \($0.pct)% (\(UnitFormat.fmtNum($0.weeklySets)) sets)" }.joined(separator: "; ")

        var sessionLines: [String] = []
        for s in recent {
            let durStr = s.endedAt.map { " (\(Int((($0 - s.startedAt) / 60_000.0).rounded())) min)" } ?? ""
            let rateStr = s.rating.map { " · rated \($0)/6" } ?? ""
            sessionLines.append("## \(UnitFormat.fmtDate(s.startedAt)) — \(s.name)\(durStr)\(rateStr)")
            for e in s.exercises {
                let sets = e.sets.filter { $0.done && !$0.isWarmup }
                guard !sets.isEmpty else { continue }
                let exName = exMap[e.exerciseId]?.name ?? e.exerciseId
                let setStr = sets.map { st -> String in
                    let w = UnitFormat.fmtNum(st.weight)
                    return st.reps > 0 ? "\(w)×\(st.reps)" : "\(w)@\(st.effort.map(String.init) ?? "?")"
                }.joined(separator: ", ")
                sessionLines.append("- \(exName): \(setStr)")
            }
        }

        let bests = RecoveryEngine.bestE1RMs(d.sessions)
        let bestLines = bests.keys.sorted { (exMap[$0]?.name ?? $0) < (exMap[$1]?.name ?? $1) }.compactMap { id -> String? in
            guard let v = bests[id], v > 0 else { return nil }
            return "- \(exMap[id]?.name ?? id): \(Int(v.rounded())) kg"
        }

        // Up to 6 most frequent exercises in recent with >= 2 sessions and e1rm > 0
        var freq: [String: Int] = [:]
        for s in recent {
            for id in Set(s.exercises.map(\.exerciseId)) {
                freq[id, default: 0] += 1
            }
        }
        let trendIds = freq.filter { $0.value >= 2 }
            .sorted { $0.value > $1.value }
            .map(\.key)
        var trendLines: [String] = []
        for id in trendIds {
            if trendLines.count >= 6 { break }
            let pts = recent.compactMap { s -> String? in
                let best = s.exercises
                    .filter { $0.exerciseId == id }
                    .flatMap { $0.sets.filter { $0.done && !$0.isWarmup && $0.reps > 0 } }
                    .map { RecoveryEngine.e1rm(weight: BodyweightMath.load($0), reps: $0.reps) }
                    .max() ?? 0
                guard best > 0 else { return nil }
                return "\(UnitFormat.fmtDate(s.startedAt, style: .isoDay)): \(Int(best.rounded()))"
            }
            if pts.count >= 2 {
                trendLines.append("- \(exMap[id]?.name ?? id): \(pts.joined(separator: ", "))")
            }
        }

        var parts: [String] = [
            "You are my strength coach. My training log from the HEVY app (last \(days) days) is below. All weights are in kg.",
            "",
            "WHAT I WANT:",
            ask,
            "",
            "HOW TO ANSWER:",
            "- Open with a 3-bullet summary of what matters most.",
            "- Draw the charts asked for. If you can create artifacts or run code, make real charts (clean, labelled axes, dates on the x-axis); otherwise use clear tables.",
            "- Use my actual numbers. Keep it short and practical: no generic advice, no disclaimers.",
            "",
            "ME: \(who) · aim \(p.weeklyGoal) workouts/week · streak \(streak.current) weeks (best \(streak.best)) · \(streak.thisWeek) this week",
            "TOTALS (last \(days) days): \(recent.count) sessions · \(total.sets) sets · \(total.reps) reps · \(total.volume) kg volume",
            "",
            "RECOVERY NOW (freshness %, sets in the last 7 days). Model: fatigue per set from closeness to my best, failure/drop sets, eccentric lifts, new exercises and my session rating; clears faster or slower with age, sex and experience. No sleep data.",
            recoveryLine,
            "",
            "SESSIONS (exercise: weight×reps; weight@N = effort 1–5 toward failure; rating = how hard the whole workout felt, 1 Easy … 6 Gandfaad, beyond my best):",
        ]
        parts.append(contentsOf: sessionLines.isEmpty ? ["(no sessions logged yet)"] : sessionLines)
        if !bestLines.isEmpty {
            parts.append("")
            parts.append("BEST EST. 1RM PER EXERCISE (all time):")
            parts.append(contentsOf: bestLines)
        }
        if !trendLines.isEmpty {
            parts.append("")
            parts.append("E1RM TREND (date: best estimated 1RM in kg, per session):")
            parts.append(contentsOf: trendLines)
        }
        return parts.joined(separator: "\n")
    }

    public enum AITarget {
        case chatgpt
        case claude
    }

    @MainActor
    public static func sendToAI(target: AITarget, prompt: String) -> Bool {
        UIPasteboard.general.string = prompt
        let base = target == .chatgpt ? "https://chatgpt.com/" : "https://claude.ai/new"
        let prefilled = prompt.count <= 6000
        let urlString: String
        // like encodeURIComponent: `.urlQueryAllowed` leaves & = + # unescaped, which cut the prompt short
        let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        if prefilled, let encoded = prompt.addingPercentEncoding(withAllowedCharacters: unreserved) {
            urlString = "\(base)?q=\(encoded)"
        } else {
            urlString = base
        }
        if let url = URL(string: urlString) {
            UIApplication.shared.open(url)
        }
        return prefilled
    }
}
