import Foundation

public enum SearchEngine {
    private static let synonyms: [String: [String]] = [
        "db": ["dumbbell"],
        "dbs": ["dumbbell"],
        "bb": ["barbell"],
        "kb": ["kettlebell"],
        "ohp": ["overhead", "press"],
        "rdl": ["romanian", "deadlift"],
        "sldl": ["stiff", "leg", "deadlift"],
        "pullup": ["pull", "up"],
        "pushup": ["push", "up"],
        "chinup": ["chin", "up"],
        "situp": ["sit", "up"],
        "pec": ["chest"],
        "pecs": ["chest"],
        "lat": ["lat"],
        "lats": ["lat"],
        "tri": ["tricep"],
        "tris": ["tricep"],
        "triceps": ["tricep"],
        "bi": ["bicep"],
        "bis": ["bicep"],
        "biceps": ["bicep"],
        "delt": ["delt"],
        "delts": ["delt"],
        "shoulders": ["shoulder"],
        "quads": ["quad"],
        "hams": ["hamstring"],
        "glutes": ["glute"],
        "abs": ["ab"],
        "calves": ["calf"],
        "bench": ["bench"],
    ]

    public static func norm(_ s: String) -> String {
        let stripped = s.lowercased()
            .replacingOccurrences(of: "’", with: "")
            .replacingOccurrences(of: "'", with: "")
            .replacingOccurrences(of: "`", with: "")
        return stripped
            .replacingOccurrences(of: #"[^a-z0-9]+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    public static func singular(_ w: String) -> String {
        if w.count > 3 && w.hasSuffix("sses") {
            return String(w.dropLast(2))
        }
        if w.count > 2 && w.hasSuffix("s") && !w.hasSuffix("ss") {
            return String(w.dropLast(1))
        }
        return w
    }

    private static func words(_ s: String) -> [String] {
        norm(s).split(separator: " ").map { singular(String($0)) }.filter { !$0.isEmpty }
    }

    private static func queryWords(_ q: String) -> [[String]] {
        let raw = norm(q).split(separator: " ").map(String.init).filter { !$0.isEmpty }
        var out: [[String]] = []
        for w in raw {
            let expanded = synonyms[w] ?? synonyms[singular(w)] ?? [singular(w)]
            for token in expanded {
                out.append([token])
            }
        }
        return out
    }

    public static func editDistanceAtMost(_ a: String, _ b: String, max maxDist: Int) -> Bool {
        let ac = Array(a)
        let bc = Array(b)
        if abs(ac.count - bc.count) > maxDist { return false }
        if ac.isEmpty { return bc.count <= maxDist }
        if bc.isEmpty { return ac.count <= maxDist }
        var prev = Array(0...bc.count)
        var curr = Array(repeating: 0, count: bc.count + 1)
        for i in 1...ac.count {
            curr[0] = i
            var rowMin = i
            for j in 1...bc.count {
                let cost = ac[i - 1] == bc[j - 1] ? 0 : 1
                let val = min(prev[j] + 1, min(curr[j - 1] + 1, prev[j - 1] + cost))
                curr[j] = val
                if val < rowMin { rowMin = val }
            }
            if rowMin > maxDist { return false }
            swap(&prev, &curr)
        }
        return prev[bc.count] <= maxDist
    }

    private struct Indexed {
        let name: String
        let nameWords: [String]
        let joined: String
        let extra: [String]
    }

    private static func index(_ e: Exercise) -> Indexed {
        let n = norm(e.name)
        var extra: [String] = []
        for m in e.primary {
            extra.append(contentsOf: words(MuscleCatalog.profile(m).name))
            extra.append(contentsOf: words(m.rawValue))
        }
        extra.append(contentsOf: words(e.equipment.label))
        return Indexed(
            name: n,
            nameWords: words(e.name),
            joined: n.replacingOccurrences(of: " ", with: ""),
            extra: extra
        )
    }

    private static func wordScore(_ alts: [String], _ x: Indexed) -> Double {
        var best = 0.0
        for w in alts {
            for nw in x.nameWords {
                if nw == w {
                    best = max(best, 3.0)
                } else if w.count >= 3 && nw.hasPrefix(w) {
                    best = max(best, 2.5)
                } else if w.count >= 3 && nw.contains(w) {
                    best = max(best, 1.8)
                } else if w.count >= 4 && editDistanceAtMost(w, nw, max: w.count >= 8 ? 2 : 1) {
                    best = max(best, 1.6)
                }
            }
            if best < 1.8 && w.count >= 3 && x.joined.contains(w) {
                best = 1.8
            }
            if best < 1.2 && x.extra.contains(where: { $0 == w || (w.count >= 3 && $0.hasPrefix(w)) }) {
                best = 1.2
            }
        }
        return best
    }

    public static func searchExercises(
        query: String,
        in list: [Exercise],
        staples: Set<String> = ExerciseCatalog.shared.stapleIds
    ) -> [Exercise] {
        let q = norm(query)
        guard !q.isEmpty else { return list }
        let qs = queryWords(query)
        guard !qs.isEmpty else { return list }
        let glued = q.replacingOccurrences(of: " ", with: "")

        var scored: [(exercise: Exercise, score: Double)] = []
        for e in list {
            let x = index(e)
            var total = 0.0
            var matchedAll = true
            for alts in qs {
                let s = wordScore(alts, x)
                if s == 0 {
                    matchedAll = false
                    break
                }
                total += s
            }
            guard matchedAll else { continue }
            if x.name == q {
                total += 20
            } else if x.name.hasPrefix(q) || x.joined.hasPrefix(glued) {
                total += 6
            } else if x.name.contains(q) {
                total += 4
            }
            if staples.contains(e.id) { total += 0.8 }
            if x.name.hasPrefix("band ") { total -= 0.6 }
            scored.append((e, total))
        }

        scored.sort { a, b in
            if a.score != b.score { return a.score > b.score }
            if a.exercise.name.count != b.exercise.name.count {
                return a.exercise.name.count < b.exercise.name.count
            }
            return a.exercise.name.localizedStandardCompare(b.exercise.name) == .orderedAscending
        }
        return scored.map(\.exercise)
    }
}
