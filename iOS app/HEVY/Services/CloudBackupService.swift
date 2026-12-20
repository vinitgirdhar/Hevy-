import Foundation

public struct SupabaseConfig: Sendable {
    public let url: String
    public let key: String

    public var isConfigured: Bool {
        !url.isEmpty && !key.isEmpty && url.hasPrefix("https://")
    }

    public static func current() -> SupabaseConfig {
        let info = Bundle.main.infoDictionary
        let plistUrl = (info?["SUPABASE_URL"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let plistKey = (info?["SUPABASE_PUBLISHABLE_KEY"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let udUrl = UserDefaults.standard.string(forKey: "hevy_supabase_url") ?? ""
        let udKey = UserDefaults.standard.string(forKey: "hevy_supabase_key") ?? ""
        let finalUrl = (!udUrl.isEmpty ? udUrl : plistUrl).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let finalKey = !udKey.isEmpty ? udKey : plistKey
        return SupabaseConfig(url: finalUrl, key: finalKey)
    }
}

private struct AuthSessionRecord: Codable, Sendable {
    let accessToken: String
    let refreshToken: String
    let userId: String
    let expiresAt: Double
}

public enum CloudError: LocalizedError, Sendable {
    case notConfigured
    case offline
    case invalidCode
    case notFound
    case server(String)

    public var errorDescription: String? {
        switch self {
        case .notConfigured: "Cloud is not set up in this build"
        case .offline: "You’re offline. Connect and try again"
        case .invalidCode: "A recovery code has 16 characters"
        case .notFound: "No backup found for that code"
        case .server(let msg): msg
        }
    }
}

public actor CloudBackupService {
    public static let shared = CloudBackupService()

    private let sessionKey = "hevy_supabase_auth_session_v1"
    private let avatarFingerprintKey = "hevy_avatar_synced_fp"
    private let session: URLSession
    private var cachedAuth: AuthSessionRecord?

    public init(session: URLSession = .shared) {
        self.session = session
        if let data = UserDefaults.standard.data(forKey: sessionKey),
           let rec = try? JSONDecoder().decode(AuthSessionRecord.self, from: data) {
            self.cachedAuth = rec
        }
    }

    public nonisolated var isConfigured: Bool {
        SupabaseConfig.current().isConfigured
    }

    public func currentUserId() -> String? {
        cachedAuth?.userId
    }

    // MARK: - Auth

    private func ensureAuth() async throws -> AuthSessionRecord {
        let cfg = SupabaseConfig.current()
        guard cfg.isConfigured else { throw CloudError.notConfigured }

        let now = Date().timeIntervalSince1970
        if let auth = cachedAuth {
            if auth.expiresAt > now + 60 {
                return auth
            }
            if let refreshed = try? await refreshSession(auth.refreshToken, config: cfg) {
                saveAuth(refreshed)
                return refreshed
            }
        }

        // Anonymous signup via GoTrue REST
        guard let url = URL(string: "\(cfg.url)/auth/v1/signup") else {
            throw CloudError.server("Invalid Supabase URL")
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = Data("{}".utf8)

        let (data, resp) = try await perform(req)
        guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw CloudError.server(extractError(data) ?? "Could not create an account")
        }
        let rec = try parseAuthResponse(data)
        saveAuth(rec)
        return rec
    }

    private func refreshSession(_ refreshToken: String, config cfg: SupabaseConfig) async throws -> AuthSessionRecord {
        guard let url = URL(string: "\(cfg.url)/auth/v1/token?grant_type=refresh_token") else {
            throw CloudError.server("Invalid Supabase URL")
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["refresh_token": refreshToken])

        let (data, resp) = try await perform(req)
        guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw CloudError.server("Session refresh failed")
        }
        return try parseAuthResponse(data)
    }

    private func parseAuthResponse(_ data: Data) throws -> AuthSessionRecord {
        struct RawUser: Decodable { let id: String }
        struct RawAuth: Decodable {
            let access_token: String
            let refresh_token: String
            let expires_in: Double?
            let user: RawUser
        }
        let raw = try JSONDecoder().decode(RawAuth.self, from: data)
        return AuthSessionRecord(
            accessToken: raw.access_token,
            refreshToken: raw.refresh_token,
            userId: raw.user.id,
            expiresAt: Date().timeIntervalSince1970 + (raw.expires_in ?? 3600)
        )
    }

    private func saveAuth(_ rec: AuthSessionRecord?) {
        cachedAuth = rec
        if let rec, let data = try? JSONEncoder().encode(rec) {
            UserDefaults.standard.set(data, forKey: sessionKey)
        } else {
            UserDefaults.standard.removeObject(forKey: sessionKey)
        }
    }

    // MARK: - Profile & Backup

    public func syncProfile(_ profile: Profile) async throws {
        let cfg = SupabaseConfig.current()
        guard cfg.isConfigured else { return }
        let auth = try await ensureAuth()
        var payload: [String: Any] = [
            "id": auth.userId,
            "name": profile.name,
            "sex": profile.bodyModel.rawValue,
            "weekly_goal": profile.weeklyGoal,
        ]
        payload["age"] = profile.age.map { $0 as Any } ?? NSNull()
        payload["height_cm"] = profile.heightCm.map { $0 as Any } ?? NSNull()
        payload["weight_kg"] = profile.weightKg.map { $0 as Any } ?? NSNull()
        payload["goal"] = profile.goal.map { $0.rawValue as Any } ?? NSNull()
        payload["experience"] = profile.experience.map { $0.rawValue as Any } ?? NSNull()

        try await postgrestUpsert(table: "profiles", jsonObject: payload, auth: auth, config: cfg)
    }

    public func backupNow(data appData: AppData, recoveryCode: String) async throws {
        let cfg = SupabaseConfig.current()
        guard cfg.isConfigured else { return }
        guard appData.profile.isOnboarded else { return }

        let auth = try await ensureAuth()
        try await syncProfile(appData.profile)

        var settingsProfile = appData.profile
        let avatarDataUrl = settingsProfile.avatar
        settingsProfile.avatar = nil
        settingsProfile.recoveryCode = nil

        let customExercises = appData.exercises.filter { $0.isCustom || $0.isToFailure }
        let buildVersion = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "511"
        let iso = ISO8601DateFormatter().string(from: Date())

        struct UserDataRow: Encodable {
            let owner: String
            let routines: [Routine]
            let sessions: [Session]
            let custom_exercises: [Exercise]
            let settings: Profile
            let app_version: String
            let updated_at: String
            let recovery_hash: String?
        }

        let rowWithHash = UserDataRow(
            owner: auth.userId,
            routines: appData.routines,
            sessions: appData.sessions,
            custom_exercises: customExercises,
            settings: settingsProfile,
            app_version: buildVersion,
            updated_at: iso,
            recovery_hash: RecoveryCodeService.sha256Hex(recoveryCode)
        )

        do {
            try await postgrestUpsertEncodable(table: "user_data", value: rowWithHash, auth: auth, config: cfg)
        } catch {
            if error.localizedDescription.contains("recovery_hash") {
                let rowNoHash = UserDataRow(
                    owner: auth.userId,
                    routines: appData.routines,
                    sessions: appData.sessions,
                    custom_exercises: customExercises,
                    settings: settingsProfile,
                    app_version: buildVersion,
                    updated_at: iso,
                    recovery_hash: nil
                )
                try await postgrestUpsertEncodable(table: "user_data", value: rowNoHash, auth: auth, config: cfg)
            } else {
                throw error
            }
        }

        try? await syncAvatar(userId: auth.userId, avatarDataUrl: avatarDataUrl, auth: auth, config: cfg)
    }

    private func syncAvatar(userId: String, avatarDataUrl: String?, auth: AuthSessionRecord, config cfg: SupabaseConfig) async throws {
        let done = UserDefaults.standard.string(forKey: avatarFingerprintKey)
        let path = "\(userId)/avatar.jpg"

        guard let avatarDataUrl, !avatarDataUrl.isEmpty else {
            guard done != nil else { return }
            try await removeAvatarObject(path: path, auth: auth, config: cfg)
            try await patchProfileAvatarPath(userId: userId, avatarPath: nil, auth: auth, config: cfg)
            UserDefaults.standard.removeObject(forKey: avatarFingerprintKey)
            return
        }

        let fp = "\(avatarDataUrl.count):\(avatarDataUrl.suffix(48))"
        if done == fp { return }

        guard let commaIdx = avatarDataUrl.firstIndex(of: ","),
              let jpegData = Data(base64Encoded: String(avatarDataUrl[avatarDataUrl.index(after: commaIdx)...])) else {
            return
        }

        guard let url = URL(string: "\(cfg.url)/storage/v1/object/avatars/\(path)") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
        req.setValue("image/jpeg", forHTTPHeaderField: "Content-Type")
        req.setValue("true", forHTTPHeaderField: "x-upsert")
        req.httpBody = jpegData

        let (data, resp) = try await perform(req)
        guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw CloudError.server(extractError(data) ?? "Avatar upload failed")
        }
        try await patchProfileAvatarPath(userId: userId, avatarPath: path, auth: auth, config: cfg)
        UserDefaults.standard.set(fp, forKey: avatarFingerprintKey)
    }

    private func removeAvatarObject(path: String, auth: AuthSessionRecord, config cfg: SupabaseConfig) async throws {
        guard let url = URL(string: "\(cfg.url)/storage/v1/object/avatars") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "DELETE"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["prefixes": [path]])
        _ = try? await perform(req)
    }

    private func patchProfileAvatarPath(userId: String, avatarPath: String?, auth: AuthSessionRecord, config cfg: SupabaseConfig) async throws {
        guard let url = URL(string: "\(cfg.url)/rest/v1/profiles?id=eq.\(userId)") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "PATCH"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = ["avatar_path": avatarPath.map { $0 as Any } ?? NSNull()]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        _ = try await perform(req)
    }

    // MARK: - Restore by Recovery Code

    public func fetchBackupByCode(_ raw: String) async throws -> AppData {
        let cfg = SupabaseConfig.current()
        guard cfg.isConfigured else { throw CloudError.notConfigured }
        let code = RecoveryCodeService.normalizeCode(raw)
        guard code.count == 16 else { throw CloudError.invalidCode }

        let auth = try await ensureAuth()
        guard let url = URL(string: "\(cfg.url)/rest/v1/rpc/restore_backup") else {
            throw CloudError.server("Invalid Supabase URL")
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["code": code])

        let (data, resp) = try await perform(req)
        guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            let msg = extractError(data) ?? "Restore failed"
            if msg.lowercased().contains("function") {
                throw CloudError.server("Restore isn’t available yet. Try again later")
            }
            throw CloudError.server("Restore failed: \(msg)")
        }

        let trimmed = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if trimmed.isEmpty || trimmed == "null" {
            throw CloudError.notFound
        }

        struct RestorePayload: Decodable {
            let routines: [Routine]?
            let sessions: [Session]?
            let custom_exercises: [Exercise]?
            let settings: Profile?
        }

        let payload = try JSONDecoder().decode(RestorePayload.self, from: data)
        var restoredProfile = payload.settings ?? Profile()
        restoredProfile.recoveryCode = code
        restoredProfile.onboarded = true

        let custom = payload.custom_exercises ?? []
        let mineIds = Set(custom.map(\.id))
        let mergedExercises = custom + ExerciseCatalog.shared.defaultExercises.filter { !mineIds.contains($0.id) }

        return AppData(
            profile: restoredProfile,
            exercises: mergedExercises,
            routines: payload.routines ?? [],
            sessions: payload.sessions ?? []
        )
    }

    // MARK: - Delete Account Everywhere

    public func deleteCloudAccount() async throws {
        let cfg = SupabaseConfig.current()
        guard cfg.isConfigured, let auth = cachedAuth else { return }

        // Remove profile photo first
        try? await removeAvatarObject(path: "\(auth.userId)/avatar.jpg", auth: auth, config: cfg)

        // Call delete_my_account RPC
        if let url = URL(string: "\(cfg.url)/rest/v1/rpc/delete_my_account") {
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue(cfg.key, forHTTPHeaderField: "apikey")
            req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = Data("{}".utf8)

            let (data, resp) = try await perform(req)
            if let http = resp as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                throw CloudError.server("Cloud delete failed: \(extractError(data) ?? "HTTP \(http.statusCode)")")
            }
        }

        // Sign out
        if let url = URL(string: "\(cfg.url)/auth/v1/logout") {
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue(cfg.key, forHTTPHeaderField: "apikey")
            req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
            _ = try? await perform(req)
        }

        saveAuth(nil)
        UserDefaults.standard.removeObject(forKey: avatarFingerprintKey)
    }

    // MARK: - Helpers

    private func postgrestUpsert(table: String, jsonObject: [String: Any], auth: AuthSessionRecord, config cfg: SupabaseConfig) async throws {
        guard let url = URL(string: "\(cfg.url)/rest/v1/\(table)") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("resolution=merge-duplicates,return=minimal", forHTTPHeaderField: "Prefer")
        req.httpBody = try JSONSerialization.data(withJSONObject: jsonObject)
        let (data, resp) = try await perform(req)
        guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw CloudError.server(extractError(data) ?? "Cloud sync failed")
        }
    }

    private func postgrestUpsertEncodable<T: Encodable>(table: String, value: T, auth: AuthSessionRecord, config cfg: SupabaseConfig) async throws {
        guard let url = URL(string: "\(cfg.url)/rest/v1/\(table)") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(cfg.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("resolution=merge-duplicates,return=minimal", forHTTPHeaderField: "Prefer")
        req.httpBody = try JSONEncoder().encode(value)
        let (data, resp) = try await perform(req)
        guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw CloudError.server(extractError(data) ?? "Cloud backup failed")
        }
    }

    private func perform(_ req: URLRequest) async throws -> (Data, URLResponse) {
        do {
            return try await session.data(for: req)
        } catch let urlErr as URLError where urlErr.code == .notConnectedToInternet || urlErr.code == .networkConnectionLost {
            throw CloudError.offline
        }
    }

    private func extractError(_ data: Data) -> String? {
        guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return (obj["message"] as? String) ?? (obj["msg"] as? String) ?? (obj["error_description"] as? String) ?? (obj["error"] as? String)
    }
}
