import Foundation

public enum BodyweightMath {
    private static let shares: [(NSRegularExpression, Double)] = {
        let rules: [(String, Double)] = [
            (#"\b(plank|hold|hang\b|dead hang|l-?sit|crawl|burpee|jump|mountain climber|jack|sprint|carry|wall sit|hollow)\b"#, 0.0),
            (#"\b(incline|knee|wall)\b.*push|push.*\b(incline|knee|wall)\b"#, 0.5),
            (#"\bdecline\b.*push|push.*\bdecline\b"#, 0.7),
            (#"push[\s-]?up"#, 0.64),
            (#"\b(pull[\s-]?up|chin[\s-]?up|muscle[\s-]?up)\b"#, 1.0),
            (#"\bdips?\b"#, 0.95),
            (#"\b(inverted|australian)\b.*row|\bbody ?weight row"#, 0.6),
            (#"\bcalf\b"#, 1.0),
            (#"\b(pistol|squat|lunge|split squat|step[\s-]?up|bulgarian)\b"#, 0.85),
            (#"\b(glute bridge|hip thrust|hip raise)\b"#, 0.6),
            (#"\b(nordic|glute ham)\b"#, 0.6),
            (#"\b(back extension|hyperextension|superman)\b"#, 0.5),
            (#"\b(leg raise|knee raise|toes to bar)\b"#, 0.3),
            (#"\b(sit[\s-]?up|crunch|v-?up)\b"#, 0.3),
        ]
        return rules.compactMap { pattern, share in
            guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return nil }
            return (re, share)
        }
    }()

    public static func bodyweightShare(name: String, equipment: Equipment) -> Double {
        guard equipment == .bodyweight else { return 0 }
        let range = NSRange(name.startIndex..., in: name)
        for (regex, share) in shares {
            if regex.firstMatch(in: name, options: [], range: range) != nil {
                return share
            }
        }
        return 0
    }

    public static func bodyweightShare(_ exercise: Exercise?) -> Double {
        guard let exercise else { return 0 }
        return bodyweightShare(name: exercise.name, equipment: exercise.equipment)
    }

    public static func load(_ set: SetEntry) -> Double {
        set.weight + (set.bw ?? 0)
    }

    public static func bodyweightFor(_ exercise: Exercise?, bodyKg: Double?) -> Double? {
        let share = bodyweightShare(exercise)
        guard share != 0, let bodyKg, bodyKg != 0 else { return nil }
        return (share * bodyKg * 10.0).rounded() / 10.0
    }

    public static func stampBodyweight(_ session: Session, exercises: [String: Exercise], bodyKg: Double?) -> Session {
        guard let bodyKg, bodyKg != 0 else { return session }
        var copy = session
        var changed = false
        for i in copy.exercises.indices {
            guard let bw = bodyweightFor(exercises[copy.exercises[i].exerciseId], bodyKg: bodyKg), bw != 0 else { continue }
            for j in copy.exercises[i].sets.indices {
                if copy.exercises[i].sets[j].done && copy.exercises[i].sets[j].bw == nil {
                    copy.exercises[i].sets[j].bw = bw
                    changed = true
                }
            }
        }
        return changed ? copy : session
    }
}
