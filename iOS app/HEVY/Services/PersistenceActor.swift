import Foundation

/// Thread-safe actor repository for local-first atomic JSON persistence with corruption guard.
public actor PersistenceActor {
    private let fileURL: URL
    private var blocked = false
    private var saveTask: Task<Void, Never>?

    public init(filename: String = "hevy_store_v1.json") {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        self.fileURL = docs.appendingPathComponent(filename)
    }

    public func load() -> (state: PersistedStoreState?, corrupted: Bool) {
        guard FileManager.default.fileExists(atPath: fileURL.path) else {
            return (nil, false)
        }
        do {
            let data = try Data(contentsOf: fileURL)
            let decoded = try JSONDecoder().decode(PersistedStoreState.self, from: data)
            return (decoded, false)
        } catch {
            // Protect corrupted store from being overwritten silently
            blocked = true
            return (nil, true)
        }
    }

    public func scheduleSave(_ state: PersistedStoreState, debounceMs: UInt64 = 300) {
        guard !blocked else { return }
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            if debounceMs > 0 {
                try? await Task.sleep(nanoseconds: debounceMs * 1_000_000)
            }
            guard !Task.isCancelled else { return }
            await self?.writeNow(state)
        }
    }

    public func saveImmediately(_ state: PersistedStoreState) {
        saveTask?.cancel()
        writeNow(state)
    }

    public func blockWrites() {
        blocked = true
        saveTask?.cancel()
    }

    public func wipeAll() {
        blocked = true
        saveTask?.cancel()
        try? FileManager.default.removeItem(at: fileURL)
    }

    private func writeNow(_ state: PersistedStoreState) {
        guard !blocked else { return }
        do {
            let data = try JSONEncoder().encode(state)
            try data.write(to: fileURL, options: [.atomic])
        } catch {
            // Ignore transient disk write failures; next write retries
        }
    }
}
