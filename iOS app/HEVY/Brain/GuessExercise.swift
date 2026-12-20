import Foundation

public struct ExerciseGuess: Hashable, Sendable {
    public let primary: [MuscleId]
    public let secondary: [MuscleId]
    public let equipment: Equipment
    public let like: String?
}

public enum GuessExerciseEngine {
    private static let equipmentWords: [(NSRegularExpression, Equipment)] = {
        let list: [(String, Equipment)] = [
            (#"\b(smith|machine|hammer strength|iso[- ]?lateral|pec deck|leg press)\b"#, .machine),
            (#"\b(cable|rope|pulley)\b"#, .cable),
            (#"\b(dumbbells?|db)\b"#, .dumbbell),
            (#"\b(kettlebells?|kb)\b"#, .kettlebell),
            (#"\b(barbell|bb|ez[- ]?bar|landmine|trap bar|hex bar)\b"#, .barbell),
            (#"\b(band|resistance)\b"#, .other),
            (#"\b(push ?ups?|pull ?ups?|chin ?ups?|dips?|plank|bodyweight|sit ?ups?|burpees?|crunch(es)?)\b"#, .bodyweight),
        ]
        return list.compactMap { pat, eq in
            (try? NSRegularExpression(pattern: pat, options: [.caseInsensitive])).map { ($0, eq) }
        }
    }()

    private static let rules: [(NSRegularExpression, [MuscleId])] = {
        let list: [(String, [MuscleId])] = [
            (#"\b(leg curls?|hamstring curls?|nordic|rdl|romanian|stiff[- ]?leg|good ?mornings?)\b"#, [.hamstring, .gluteal]),
            (#"\b(back extensions?|hyper ?extensions?|hypers?|lower back|superman)\b"#, [.lowerBack]),
            (#"\b(deadlifts?|rack pulls?)\b"#, [.lowerBack, .hamstring, .gluteal]),
            (#"\b(leg extensions?|quads?|sissy|sleds?|prowler)\b"#, [.quadriceps]),
            (#"\b(squats?|leg press|lunges?|step ?ups?|split squats?|hack)\b"#, [.quadriceps, .gluteal]),
            (#"\b(hip thrusts?|glutes?|bridges?|kickbacks?|abduct(ion|or)s?)\b"#, [.gluteal]),
            (#"\b(adduct(ion|or)s?|inner thighs?)\b"#, [.adductors]),
            (#"\b(calf|calves|calf raises?)\b"#, [.calves]),
            (#"\b(shrugs?|traps?)\b"#, [.trapezius]),
            (#"\b(face pulls?|rear delts?|reverse fly|reverse pec)\b"#, [.deltoids, .upperBack]),
            (#"\b(lateral raises?|side raises?|front raises?|shoulders?|delts?|deltoids?|overhead press|military|arnold|ohp)\b"#, [.deltoids]),
            (#"\b(triceps?|pushdowns?|push ?downs?|skull ?crushers?|kickbacks? tricep|french press|dips?)\b"#, [.triceps]),
            (#"\b(wrist|forearms?|grip|farmers?)\b"#, [.forearm]),
            (#"\b(curls?|biceps?|preacher)\b"#, [.biceps]),
            (#"\b(rows?|rowing|pull ?downs?|pulldowns?|pull ?ups?|chin ?ups?|lats?|back|pullovers?)\b"#, [.upperBack]),
            (#"\b(chest|bench|pecs?|fly|flyes|flies|push ?ups?|chest press|incline press|decline press)\b"#, [.chest]),
            (#"\b(obliques?|twists?|woodchops?|side bends?|pallof)\b"#, [.obliques]),
            (#"\b(abs?|crunch(es)?|sit ?ups?|planks?|core|leg raises?|knee raises?|rollouts?|hollow)\b"#, [.abs]),
            (#"\b(press)\b"#, [.chest]),
        ]
        return list.compactMap { pat, ms in
            (try? NSRegularExpression(pattern: pat, options: [.caseInsensitive])).map { ($0, ms) }
        }
    }()

    private static let stopWords: Set<String> = ["the", "a", "with", "on", "and", "of", "to"]

    private static func tokenWords(_ s: String) -> [String] {
        let cleaned = s.lowercased().replacingOccurrences(of: #"[^a-z0-9 ]+"#, with: " ", options: .regularExpression)
        return cleaned
            .split(whereSeparator: { $0.isWhitespace })
            .map(String.init)
            .filter { !$0.isEmpty && !stopWords.contains($0) }
            .map { $0.hasSuffix("s") ? String($0.dropLast()) : $0 }
    }

    private static func closest(name: String, library: [Exercise]) -> Exercise? {
        let mine = Set(tokenWords(name))
        guard !mine.isEmpty else { return nil }
        var best: Exercise?
        var bestScore = 0.0
        for e in library {
            let theirs = Set(tokenWords(e.name))
            let inter = mine.intersection(theirs).count
            let uni = mine.union(theirs).count
            guard uni > 0 else { continue }
            let s = Double(inter) / Double(uni)
            if s > bestScore {
                bestScore = s
                best = e
            }
        }
        return bestScore >= 0.6 ? best : nil
    }

    public static func guessExercise(name: String, library: [Exercise]) -> ExerciseGuess {
        let lower = " " + name.lowercased() + " "
        let lowerRange = NSRange(lower.startIndex..., in: lower)
        let typedEquipment = equipmentWords.first(where: { $0.0.firstMatch(in: lower, options: [], range: lowerRange) != nil })?.1

        if let match = closest(name: name, library: library) {
            return ExerciseGuess(
                primary: match.primary,
                secondary: match.secondary,
                equipment: typedEquipment ?? match.equipment,
                like: match.name
            )
        }

        var rest = lower
        var primary: [MuscleId] = []
        for (regex, muscles) in rules {
            let range = NSRange(rest.startIndex..., in: rest)
            if regex.firstMatch(in: rest, options: [], range: range) != nil {
                rest = regex.stringByReplacingMatches(in: rest, options: [], range: range, withTemplate: " ")
                for m in muscles where !primary.contains(m) {
                    primary.append(m)
                }
            }
        }
        return ExerciseGuess(
            primary: primary,
            secondary: MuscleCatalog.inferSecondary(primary: primary),
            equipment: typedEquipment ?? .other,
            like: nil
        )
    }
}
