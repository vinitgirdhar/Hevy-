import CryptoKit
import Foundation
import Security

public enum RecoveryCodeService {
    /// 31 unambiguous characters (omits 0, O, 1, I, L) matching `src/lib/recoveryCode.ts`.
    public static let alphabet = Array("23456789ABCDEFGHJKMNPQRSTUVWXYZ")

    public static func newRecoveryCode() -> String {
        var bytes = [UInt8](repeating: 0, count: 16)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        if status != errSecSuccess {
            for i in bytes.indices { bytes[i] = UInt8.random(in: 0...255) }
        }
        return String(bytes.map { alphabet[Int($0) % alphabet.count] })
    }

    public static func normalizeCode(_ raw: String) -> String {
        raw.uppercased().replacingOccurrences(of: #"[^0-9A-Z]"#, with: "", options: .regularExpression)
    }

    public static func formatCode(_ code: String) -> String {
        let clean = normalizeCode(code)
        var parts: [String] = []
        var idx = clean.startIndex
        while idx < clean.endIndex {
            let end = clean.index(idx, offsetBy: 4, limitedBy: clean.endIndex) ?? clean.endIndex
            parts.append(String(clean[idx..<end]))
            idx = end
        }
        return parts.joined(separator: "-")
    }

    public static func sha256Hex(_ text: String) -> String {
        let digest = SHA256.hash(data: Data(text.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }
}
