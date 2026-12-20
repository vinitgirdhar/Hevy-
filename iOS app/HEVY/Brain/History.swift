import Foundation

public struct LoggedSet: Identifiable, Hashable, Sendable {
    public var id: String { "\(sessionId)-\(set.id)" }
    public let sessionId: String
    public let set: SetEntry
    public let t: Double
    public let pr: Bool
}

public struct DayGroup: Identifiable, Hashable, Sendable {
    public var id: Double { day }
    public let day: Double
    public let sets: [LoggedSet]
    public let volume: Double
    public let volumePR: Bool
}

public enum HistoryEngine {
    public static func prScore(_ set: SetEntry) -> Double {
        if set.isWarmup || set.reps <= 0 { return 0 }
        let l = BodyweightMath.load(set)
        return l > 0 ? RecoveryEngine.e1rm(weight: l, reps: set.reps) : Double(set.reps) / 1000.0
    }

    public static func loggedSets(_ sessions: [Session], exerciseId: String) -> [LoggedSet] {
        var raw: [(idx: Int, sessionId: String, set: SetEntry, t: Double)] = []
        var counter = 0
        for s in sessions {
            for e in s.exercises where e.exerciseId == exerciseId {
                for st in e.sets where st.done {
                    raw.append((counter, s.id, st, st.completedAt ?? s.startedAt))
                    counter += 1
                }
            }
        }
        raw.sort { a, b in
            if a.t != b.t { return a.t < b.t }
            return a.idx < b.idx
        }

        var bestBefore = 0.0
        var bestToday = 0.0
        var currentDay: Double = -1
        var out: [LoggedSet] = []
        for item in raw {
            let d = StatsEngine.startOfDay(item.t)
            if d != currentDay {
                bestBefore = max(bestBefore, bestToday)
                bestToday = 0
                currentDay = d
            }
            let v = prScore(item.set)
            let isPR = bestBefore > 0 && v > max(bestBefore, bestToday)
            bestToday = max(bestToday, v)
            out.append(LoggedSet(sessionId: item.sessionId, set: item.set, t: item.t, pr: isPR))
        }
        return out
    }

    public static func groupByDay(_ sets: [LoggedSet]) -> [DayGroup] {
        var order: [Double] = []
        var grouped: [Double: [LoggedSet]] = [:]
        for l in sets {
            let d = StatsEngine.startOfDay(l.t)
            if grouped[d] == nil { order.append(d) }
            grouped[d, default: []].append(l)
        }
        var bestVol = 0.0
        var out: [DayGroup] = []
        for d in order {
            let list = grouped[d] ?? []
            let volume = list.reduce(0.0) { acc, l in
                l.set.isWarmup ? acc : acc + BodyweightMath.load(l.set) * Double(l.set.reps)
            }
            let volumePR = bestVol > 0 && volume > bestVol
            bestVol = max(bestVol, volume)
            out.append(DayGroup(day: d, sets: list, volume: volume, volumePR: volumePR))
        }
        return out
    }
}
