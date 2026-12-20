import Foundation

public enum ImportSource: String, Sendable {
    case hevy = "Hevy"
    case strong = "Strong"
    case fitNotes = "FitNotes"
    case hevyThisApp = "HEVY (this app)"
    case csv = "CSV"
}

public struct ImportedSet: Hashable, Sendable {
    public let weight: Double
    public let reps: Int
    public let warmup: Bool
    public let tag: SetTag?
    public let effort: Int?
}

public struct ImportedWorkoutExercise: Hashable, Sendable {
    public let name: String
    public var sets: [ImportedSet]
}

public struct ImportedWorkout: Hashable, Sendable {
    public let name: String
    public let startedAt: Double
    public var endedAt: Double?
    public var exercises: [ImportedWorkoutExercise]
}

public struct ParsedCSVFile: Sendable {
    public let source: ImportSource
    public let unit: WeightUnit?
    public let workouts: [ImportedWorkout]
}

public struct ImportPlan: Sendable {
    public let sessions: [Session]
    public let newExercises: [Exercise]
    public let duplicates: Int
    public let sets: Int
    public let matched: Int
}

public enum ImportError: LocalizedError, Sendable {
    case message(String)
    public var errorDescription: String? {
        if case .message(let m) = self { return m }
        return nil
    }
}

public enum WorkoutImporter {
    // MARK: - RFC 4180 CSV Parser

    public static func parseCSV(_ rawText: String) -> [[String]] {
        let text = rawText.hasPrefix("\u{FEFF}") ? String(rawText.dropFirst()) : rawText
        let firstLine = text.split(whereSeparator: { $0 == "\n" || $0 == "\r" }).first.map(String.init) ?? ""
        let semiCount = firstLine.filter { $0 == ";" }.count
        let commaCount = firstLine.filter { $0 == "," }.count
        let sep: Character = semiCount > commaCount ? ";" : ","

        var rows: [[String]] = []
        var row: [String] = []
        var field = ""
        var inQuotes = false
        let chars = Array(text)
        var i = 0
        while i < chars.count {
            let ch = chars[i]
            if inQuotes {
                if ch == "\"" {
                    if i + 1 < chars.count && chars[i + 1] == "\"" {
                        field.append("\"")
                        i += 2
                        continue
                    } else {
                        inQuotes = false
                    }
                } else {
                    field.append(ch)
                }
            } else {
                if ch == "\"" && field.isEmpty {
                    inQuotes = true
                } else if ch == sep {
                    row.append(field)
                    field = ""
                } else if ch == "\r" || ch == "\n" {
                    row.append(field)
                    field = ""
                    if row.contains(where: { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) {
                        rows.append(row)
                    }
                    row = []
                    if ch == "\r" && i + 1 < chars.count && chars[i + 1] == "\n" {
                        i += 1
                    }
                } else {
                    field.append(ch)
                }
            }
            i += 1
        }
        if !field.isEmpty || !row.isEmpty {
            row.append(field)
            if row.contains(where: { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) {
                rows.append(row)
            }
        }
        return rows
    }

    // MARK: - Date & Duration Parsers

    private static let months: [String: Int] = [
        "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
        "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
    ]

    private static func h12(_ h: Int, _ ap: String?) -> Int {
        guard let ap, !ap.isEmpty else { return h }
        return (h % 12) + (ap.lowercased().hasPrefix("p") ? 12 : 0)
    }

    private static func makeLocalMs(year: Int, month: Int, day: Int, hour: Int = 12, minute: Int = 0, second: Int = 0) -> Double? {
        var comps = DateComponents()
        comps.year = year
        comps.month = month
        comps.day = day
        comps.hour = hour
        comps.minute = minute
        comps.second = second
        guard let date = Calendar.current.date(from: comps) else { return nil }
        return date.timeIntervalSince1970 * 1000.0
    }

    private static func matchGroups(_ pattern: String, in text: String) -> [String?]? {
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]),
              let m = re.firstMatch(in: text, options: [], range: NSRange(text.startIndex..., in: text)) else {
            return nil
        }
        return (0..<m.numberOfRanges).map { idx in
            let r = m.range(at: idx)
            guard r.location != NSNotFound, let sr = Range(r, in: text) else { return nil }
            return String(text[sr])
        }
    }

    public static func parseDate(_ raw: String) -> Double? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return nil }

        // 1. ISO with explicit TZ
        if s.range(of: #"^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$"#, options: .regularExpression) != nil {
            let f1 = ISO8601DateFormatter()
            f1.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let d = f1.date(from: s) { return d.timeIntervalSince1970 * 1000.0 }
            let f2 = ISO8601DateFormatter()
            f2.formatOptions = [.withInternetDateTime]
            if let d = f2.date(from: s) { return d.timeIntervalSince1970 * 1000.0 }
        }

        // 2. YYYY[-/.]M[-/.]D [T ]H:MM(:SS)? (AM|PM)?
        if let g = matchGroups(#"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?"#, in: s),
           let y = g[1].flatMap(Int.init), let mo = g[2].flatMap(Int.init), let d = g[3].flatMap(Int.init) {
            let hr = g[4].flatMap(Int.init).map { h12($0, g[7]) } ?? 12
            let mi = g[5].flatMap(Int.init) ?? 0
            let sc = g[6].flatMap(Int.init) ?? 0
            return makeLocalMs(year: y, month: mo, day: d, hour: hr, minute: mi, second: sc)
        }

        // 3. D Mon YYYY[, ] (H:MM(:SS)? AM/PM)?
        if let g = matchGroups(#"^(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?"#, in: s),
           let d = g[1].flatMap(Int.init), let mo = g[2].flatMap({ months[$0.lowercased()] }), let y = g[3].flatMap(Int.init) {
            let hr = g[4].flatMap(Int.init).map { h12($0, g[7]) } ?? 12
            let mi = g[5].flatMap(Int.init) ?? 0
            let sc = g[6].flatMap(Int.init) ?? 0
            return makeLocalMs(year: y, month: mo, day: d, hour: hr, minute: mi, second: sc)
        }

        // 4. Mon D[,] YYYY[, ] (H:MM(:SS)? AM/PM)?
        if let g = matchGroups(#"^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?"#, in: s),
           let mo = g[1].flatMap({ months[$0.lowercased()] }), let d = g[2].flatMap(Int.init), let y = g[3].flatMap(Int.init) {
            let hr = g[4].flatMap(Int.init).map { h12($0, g[7]) } ?? 12
            let mi = g[5].flatMap(Int.init) ?? 0
            let sc = g[6].flatMap(Int.init) ?? 0
            return makeLocalMs(year: y, month: mo, day: d, hour: hr, minute: mi, second: sc)
        }

        // 5. DD/MM/YYYY[, ] H:MM AM/PM
        if let g = matchGroups(#"^(\d{1,2})/(\d{1,2})/(\d{4}),?\s*(?:(\d{1,2}):(\d{2})\s*(am|pm)?)?"#, in: s),
           let d = g[1].flatMap(Int.init), let mo = g[2].flatMap(Int.init), let y = g[3].flatMap(Int.init) {
            let hr = g[4].flatMap(Int.init).map { h12($0, g[6]) } ?? 12
            let mi = g[5].flatMap(Int.init) ?? 0
            return makeLocalMs(year: y, month: mo, day: d, hour: hr, minute: mi, second: 0)
        }

        return nil
    }

    public static func parseDuration(_ raw: String) -> Double? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return nil }
        if s.allSatisfy(\.isNumber), let secs = Double(s) {
            return secs * 1000.0
        }
        var total = 0.0
        if let g = matchGroups(#"(\d+)\s*h"#, in: s), let v = g[1].flatMap(Double.init) { total += v * 3_600_000 }
        if let g = matchGroups(#"(\d+)\s*m"#, in: s), let v = g[1].flatMap(Double.init) { total += v * 60_000 }
        if let g = matchGroups(#"(\d+)\s*s"#, in: s), let v = g[1].flatMap(Double.init) { total += v * 1_000 }
        return total > 0 ? total : nil
    }

    // MARK: - Read Export

    private static func findCol(_ head: [String], patterns: [String]) -> Int? {
        for p in patterns {
            if let idx = head.firstIndex(where: { $0.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }) {
                return idx
            }
        }
        return nil
    }

    private static func parseNum(_ s: String?) -> Double {
        guard let s else { return 0 }
        let cleaned = s.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")
        guard let v = Double(cleaned), v.isFinite else { return 0 }
        return v
    }

    public static func readExport(_ text: String) throws -> ParsedCSVFile {
        let rows = parseCSV(text)
        guard rows.count >= 2 else {
            throw ImportError.message("This file is empty or not a CSV export.")
        }
        let head = rows[0].map { $0.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }

        let cDate = findCol(head, patterns: [#"^start_time$"#, #"^date$"#, #"^workout date$"#, #"^start time$"#, #"date"#])
        let cEnd = findCol(head, patterns: [#"^end_time$"#, #"^end time$"#])
        let cTitle = findCol(head, patterns: [#"^title$"#, #"^workout name$"#, #"^session$"#, #"^routine"#, #"^workout$"#])
        let cEx = findCol(head, patterns: [#"^exercise_title$"#, #"^exercise name$"#, #"^exercise$"#, #"exercise"#])
        let cSetType = findCol(head, patterns: [#"^set_type$"#, #"^set order$"#, #"^set type$"#])
        let cWarmup = findCol(head, patterns: [#"^warmup$"#, #"warm"#])
        let cWeight = findCol(head, patterns: [#"^weight_kg$"#, #"^weight_lbs?$"#, #"^weight \((kgs?|lbs?)\)$"#, #"^weight$"#, #"^weight"#])
        let cUnit = findCol(head, patterns: [#"^weight unit$"#, #"^unit$"#])
        let cReps = findCol(head, patterns: [#"^reps$"#, #"^rep"#])
        let cRpe = findCol(head, patterns: [#"^rpe$"#, #"^effort"#])
        let cDur = findCol(head, patterns: [#"^duration$"#, #"^duration_min$"#])

        guard let colDate = cDate, let colEx = cEx, let colReps = cReps else {
            throw ImportError.message("Couldn’t find date, exercise and reps columns in this CSV.")
        }

        let source: ImportSource = {
            if head.contains("exercise_title") { return .hevy }
            if head.contains("effort_1to5") { return .hevyThisApp }
            if head.contains("set order") && head.contains("workout name") { return .strong }
            if head.contains("category") { return .fitNotes }
            return .csv
        }()

        var unitGuess: WeightUnit? = {
            guard let cw = cWeight else { return nil }
            let h = head[cw]
            if h.contains("lb") { return .lb }
            if h.contains("kg") { return .kg }
            return nil
        }()

        func cell(_ r: [String], _ idx: Int?) -> String {
            guard let idx, idx < r.count else { return "" }
            return r[idx].trimmingCharacters(in: .whitespacesAndNewlines)
        }

        var workoutOrder: [String] = []
        var workoutsMap: [String: ImportedWorkout] = [:]

        for r in rows.dropFirst() {
            guard let start = parseDate(cell(r, colDate)) else { continue }
            let exName = cell(r, colEx)
            guard !exName.isEmpty else { continue }
            let setType = cell(r, cSetType).lowercased()
            if setType == "rest timer" || setType == "note" { continue }
            let reps = Int(parseNum(cell(r, colReps)).rounded())
            guard reps > 0 else { continue }

            if unitGuess == nil, let cu = cUnit {
                let u = cell(r, cu).lowercased()
                if u.contains("lb") { unitGuess = .lb }
                else if u.contains("kg") { unitGuess = .kg }
            }

            let titleRaw = cell(r, cTitle)
            let title = titleRaw.isEmpty ? "Workout" : titleRaw
            let key = "\(Int64(start))|\(title)"

            if workoutsMap[key] == nil {
                var ended = cEnd.flatMap { parseDate(cell(r, $0)) }
                if ended == nil, let cd = cDur {
                    let durRaw = cell(r, cd)
                    if head[cd] == "duration_min" {
                        let m = parseNum(durRaw)
                        if m > 0 { ended = start + m * 60_000.0 }
                    } else if let ms = parseDuration(durRaw) {
                        ended = start + ms
                    }
                }
                workoutOrder.append(key)
                workoutsMap[key] = ImportedWorkout(name: title, startedAt: start, endedAt: ended, exercises: [])
            }

            let weight = cWeight.map { parseNum(cell(r, $0)) } ?? 0
            let warmCol = cell(r, cWarmup)
            let warmup = setType == "warmup" || setType == "w"
                || warmCol.range(of: #"^(yes|true|1)$"#, options: [.regularExpression, .caseInsensitive]) != nil
            let tag: SetTag? = {
                if setType == "dropset" || setType == "d" { return .drop }
                if setType == "failure" || setType == "f" { return .failure }
                return nil
            }()
            let effort: Int? = {
                guard let cr = cRpe, head[cr] == "effort_1to5" else { return nil }
                let v = parseNum(cell(r, cr))
                guard v >= 1 && v <= 5 else { return nil }
                return Int(v.rounded())
            }()

            let set = ImportedSet(weight: weight, reps: reps, warmup: warmup, tag: tag, effort: effort)
            var w = workoutsMap[key]!
            if let ei = w.exercises.firstIndex(where: { $0.name == exName }) {
                w.exercises[ei].sets.append(set)
            } else {
                w.exercises.append(ImportedWorkoutExercise(name: exName, sets: [set]))
            }
            workoutsMap[key] = w
        }

        let sorted = workoutOrder.compactMap { workoutsMap[$0] }.sorted { $0.startedAt < $1.startedAt }
        guard !sorted.isEmpty else {
            throw ImportError.message("No workouts with reps were found in this file.")
        }
        return ParsedCSVFile(source: source, unit: unitGuess, workouts: sorted)
    }

    // MARK: - Exercise Matching & Planning

    private static func clean(_ s: String) -> String {
        s.lowercased()
            .replacingOccurrences(of: #"[–—-]"#, with: " ", options: .regularExpression)
            .replacingOccurrences(of: #"[^a-z0-9 ]"#, with: " ", options: .regularExpression)
            .replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static let equipRules: [(String, Equipment, String)] = [
        (#"smith"#, .machine, "smith machine"),
        (#"dumbbell"#, .dumbbell, "dumbbell"),
        (#"barbell|ez bar|ez-bar|trap bar"#, .barbell, "barbell"),
        (#"cable"#, .cable, "cable"),
        (#"machine|lever|plate loaded"#, .machine, "machine"),
        (#"kettlebell"#, .kettlebell, "kettlebell"),
        (#"band"#, .other, "band"),
        (#"body ?weight|assisted|weighted"#, .bodyweight, ""),
    ]

    private static let aliases: [(String, String)] = [
        (#"\bbiceps? curl\b"#, "curl"),
        (#"\btriceps\b"#, "tricep"),
        (#"\bbent over row\b"#, "row"),
        (#"^(butterfly|pec deck|chest fly machine)$"#, "pec deck"),
        (#"\bcable (fly )?crossovers?\b|\bcable fly crossovers?\b"#, "cable fly"),
        (#"\b(rear delt )?reverse fly\b"#, "rear delt fly"),
        (#"\bskullcrushers?\b"#, "skull crusher"),
        (#"\bpull ?ups?\b"#, "pull up"),
        (#"\bchin ?ups?\b"#, "chin up"),
        (#"\bpush ?ups?\b"#, "push up"),
    ]

    private static let dumbbellNames: [String: String] = [
        "incline bench press": "incline dumbbell press",
        "bench press": "dumbbell bench press",
        "overhead press": "dumbbell shoulder press",
        "shoulder press": "dumbbell shoulder press",
        "curl": "dumbbell curl",
    ]

    public static func matchExercise(_ name: String, in list: [Exercise]) -> Exercise? {
        let cleanedAll = clean(name)
        let byClean = Dictionary(list.map { (clean($0.name), $0) }, uniquingKeysWith: { first, _ in first })
        if let direct = byClean[cleanedAll] { return direct }

        var raw = name
        var hint = ""
        if let g = matchGroups(#"^(.*?)\s*\(([^)]*)\)\s*$"#, in: name) {
            raw = g[1] ?? name
            hint = g[2] ?? ""
        }
        let cleanedHint = clean(hint)
        let cleanedRaw = clean(raw)

        let eq: (Equipment, String)? = {
            for (pat, e, prefix) in equipRules {
                if cleanedHint.range(of: pat, options: .regularExpression) != nil {
                    return (e, prefix)
                }
            }
            for (pat, e, prefix) in equipRules {
                if cleanedRaw.range(of: pat, options: .regularExpression) != nil {
                    return (e, prefix)
                }
            }
            return nil
        }()

        func applyAliases(_ s: String) -> String {
            var out = s
            for (pat, rep) in aliases {
                out = out.replacingOccurrences(of: pat, with: rep, options: .regularExpression)
            }
            return out.trimmingCharacters(in: .whitespacesAndNewlines)
        }

        func byExact(_ base: String) -> Exercise? {
            if let eq, eq.0 == .dumbbell, let mapped = dumbbellNames[base], let hit = byClean[mapped] {
                return hit
            }
            let tries: [String] = eq != nil ? ["\(eq!.1) \(base)".trimmingCharacters(in: .whitespaces), base, "\(base) \(eq!.1)".trimmingCharacters(in: .whitespaces)] : [base]
            for t in tries {
                guard let hit = byClean[t] else { continue }
                if t == base, let eq {
                    if hit.equipment == eq.0 || eq.0 == .barbell || eq.0 == .bodyweight {
                        return hit
                    }
                    continue
                }
                return hit
            }
            return nil
        }

        let ok: (Exercise) -> Bool = { e in
            guard let eq else { return true }
            return e.equipment == eq.0 || eq.0 == .bodyweight
        }

        let base = applyAliases(cleanedRaw)
        if let hit = byExact(base) { return hit }
        let full = eq != nil && !eq!.1.isEmpty ? "\(eq!.1) \(base)" : base
        if let hit = SearchEngine.searchExercises(query: full, in: list).first(where: ok) { return hit }

        let parts = raw.replacingOccurrences(of: " – ", with: " - ").replacingOccurrences(of: " — ", with: " - ").components(separatedBy: " - ")
        if parts.count > 1 {
            let short = applyAliases(clean(parts[0]))
            if let hit = byExact(short) { return hit }
            if let hit = SearchEngine.searchExercises(query: short, in: list).first(where: ok) { return hit }
        }
        return nil
    }

    public static func planImport(
        file: ParsedCSVFile,
        unit: WeightUnit,
        exercises: [Exercise],
        existing: [Session]
    ) -> ImportPlan {
        func toKg(_ w: Double) -> Double {
            let raw = unit == .lb ? w / UnitFormat.lbPerKg : w
            return (raw * 100.0).rounded() / 100.0
        }

        var working = exercises
        var newExercises: [Exercise] = []
        var sessions: [Session] = []
        var duplicates = 0
        var totalSets = 0
        var matchedNames = Set<String>()

        for w in file.workouts {
            let wLower = w.name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            let isDup = existing.contains { s in
                abs(s.startedAt - w.startedAt) < 300_000.0
                    && s.name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == wLower
            }
            if isDup {
                duplicates += 1
                continue
            }

            var sessEx: [SessionExercise] = []
            var setCount = 0
            for ex in w.exercises {
                let resolved: Exercise
                if let hit = matchExercise(ex.name, in: working) {
                    resolved = hit
                    matchedNames.insert(ex.name)
                } else {
                    let g = GuessExerciseEngine.guessExercise(name: ex.name, library: working)
                    let created = Exercise(
                        id: UnitFormat.uid(),
                        name: ex.name,
                        primary: g.primary,
                        secondary: g.secondary,
                        equipment: g.equipment,
                        custom: true
                    )
                    working.append(created)
                    newExercises.append(created)
                    resolved = created
                }

                let sets = ex.sets.map { st -> SetEntry in
                    setCount += 1
                    totalSets += 1
                    return SetEntry(
                        id: UnitFormat.uid(),
                        weight: toKg(st.weight),
                        reps: st.reps,
                        done: true,
                        warmup: st.warmup ? true : nil,
                        tag: st.tag,
                        effort: st.effort
                    )
                }
                sessEx.append(SessionExercise(id: UnitFormat.uid(), exerciseId: resolved.id, sets: sets))
            }

            let ended = w.endedAt ?? (w.startedAt + Double(setCount) * 3.0 * 60_000.0)
            sessions.append(Session(
                id: UnitFormat.uid(),
                name: w.name,
                startedAt: w.startedAt,
                endedAt: ended,
                exercises: sessEx
            ))
        }

        return ImportPlan(
            sessions: sessions,
            newExercises: newExercises,
            duplicates: duplicates,
            sets: totalSets,
            matched: matchedNames.count
        )
    }
}
