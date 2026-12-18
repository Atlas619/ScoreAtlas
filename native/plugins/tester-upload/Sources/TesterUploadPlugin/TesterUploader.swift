import Foundation

// Test sessions sent by iOS itself (a background URLSession): the transfers go on while the app is in the background,
// suspended or closed by the system, and pick up again when the app next opens after a force-quit. Kept on disk in the
// app's Application Support folder, TesterUpload/<id>/:
//   files/<name>   each file of the session (removed once the test box has it)
//   manifest.json  sent last-or-first to …/done?wait=1 (the box lists the session once every file is there)
//   state.json     { id, url, key, seconds, pending: [names, "@done"], total, error }
// TesterUpload/sent.json keeps the last sessions sent, for Settings → Testing.
final class TesterUploader: NSObject, URLSessionTaskDelegate, URLSessionDataDelegate {
    static let enabled: Bool = (Bundle.main.bundleIdentifier ?? "").hasSuffix(".dev")
    static let shared = TesterUploader()

    private let q = DispatchQueue(label: "com.atlas619.scoreatlas.tester-upload")
    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.background(withIdentifier: (Bundle.main.bundleIdentifier ?? "scoreatlas") + ".tester-upload")
        config.sessionSendsLaunchEvents = true
        config.isDiscretionary = false
        config.timeoutIntervalForResource = 7 * 24 * 3600
        let ops = OperationQueue()
        ops.maxConcurrentOperationCount = 1
        return URLSession(configuration: config, delegate: self, delegateQueue: ops)
    }()
    private var bodies: [Int: Data] = [:] // the test box's answers, by task

    private var root: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("TesterUpload", isDirectory: true)
    }
    private func dir(_ id: String) -> URL { root.appendingPathComponent(id, isDirectory: true) }

    private static func safe(_ s: String) -> Bool {
        !s.isEmpty && s.count <= 80 && s.range(of: "^[A-Za-z0-9._-]+$", options: .regularExpression) != nil && s != "." && s != ".."
    }

    // MARK: the page's calls

    func add(id: String, name: String, data: Data, done: @escaping (String?) -> Void) {
        q.async {
            guard Self.safe(id), Self.safe(name) else { done("Bad name"); return }
            do {
                let files = self.dir(id).appendingPathComponent("files", isDirectory: true)
                try FileManager.default.createDirectory(at: files, withIntermediateDirectories: true)
                try data.write(to: files.appendingPathComponent(name), options: .atomic)
                done(nil)
            } catch { done(error.localizedDescription) }
        }
    }

    func submit(id: String, url: String, key: String, manifest: String, done: @escaping (String?) -> Void) {
        q.async {
            guard Self.safe(id), let m = manifest.data(using: .utf8),
                  let obj = try? JSONSerialization.jsonObject(with: m) as? [String: Any],
                  let files = obj["files"] as? [[String: Any]] else { done("Bad manifest"); return }
            let names = files.compactMap { $0["name"] as? String }
            let folder = self.dir(id).appendingPathComponent("files", isDirectory: true)
            for n in names where !FileManager.default.fileExists(atPath: folder.appendingPathComponent(n).path) {
                done("\(n) wasn't handed over"); return
            }
            do {
                try m.write(to: self.dir(id).appendingPathComponent("manifest.json"), options: .atomic)
                let state: [String: Any] = ["id": id, "url": url, "key": key, "seconds": obj["seconds"] ?? 0,
                                            "pending": names + ["@done"], "total": names.count + 1, "submitted": Date().timeIntervalSince1970]
                try self.write(state, id)
            } catch { done(error.localizedDescription); return }
            done(nil)
            self.schedule([id])
        }
    }

    func setKey(_ key: String) {
        q.async {
            for id in self.ids() {
                guard var s = self.read(id) else { continue }
                s["key"] = key
                s["error"] = nil
                try? self.write(s, id)
            }
            self.schedule(self.ids())
        }
    }

    func status(_ done: @escaping ([String: Any]) -> Void) {
        q.async {
            var list: [[String: Any]] = []
            for id in self.ids() {
                guard let s = self.read(id) else { continue }
                list.append(["id": id, "left": (s["pending"] as? [String])?.count ?? 0, "total": s["total"] ?? 0,
                             "seconds": s["seconds"] ?? 0, "error": s["error"] ?? NSNull()])
            }
            done(["enabled": true, "sessions": list, "sent": self.sentList()])
        }
    }

    // At start: the session iOS kept is reattached, and anything not on its way is sent again
    func resume() {
        q.async { self.schedule(self.ids()) }
    }

    // MARK: sending

    private func schedule(_ which: [String]) {
        session.getAllTasks { tasks in
            self.q.async {
                let running = Set(tasks.filter { $0.state == .running || $0.state == .suspended }.compactMap { $0.taskDescription })
                for id in which {
                    guard let s = self.read(id), s["error"] == nil, let pending = s["pending"] as? [String] else { continue }
                    for name in pending where !running.contains("\(id)|\(name)") { self.start(id: id, name: name, state: s, after: 0) }
                }
            }
        }
    }

    private func start(id: String, name: String, state s: [String: Any], after: TimeInterval) {
        guard let base = s["url"] as? String, let key = s["key"] as? String else { return }
        let isDone = name == "@done"
        let path = isDone ? "\(base)/\(id)/done?wait=1" : "\(base)/\(id)/files/\(name)"
        guard let url = URL(string: path) else { return }
        let file = isDone ? dir(id).appendingPathComponent("manifest.json") : dir(id).appendingPathComponent("files", isDirectory: true).appendingPathComponent(name)
        guard FileManager.default.fileExists(atPath: file.path) else { finished(id: id, name: name); return }
        var req = URLRequest(url: url)
        req.httpMethod = isDone ? "POST" : "PUT"
        req.setValue(key, forHTTPHeaderField: "X-ScoreAtlas-Test")
        req.setValue(isDone ? "application/json" : "application/octet-stream", forHTTPHeaderField: "Content-Type")
        let task = session.uploadTask(with: req, fromFile: file)
        task.taskDescription = "\(id)|\(name)"
        if after > 0 { task.earliestBeginDate = Date().addingTimeInterval(after) }
        task.resume()
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        bodies[dataTask.taskIdentifier, default: Data()].append(data)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        let body = bodies.removeValue(forKey: task.taskIdentifier)
        guard let desc = task.taskDescription, let bar = desc.firstIndex(of: "|") else { return }
        let id = String(desc[..<bar]), name = String(desc[desc.index(after: bar)...])
        let code = (task.response as? HTTPURLResponse)?.statusCode ?? 0
        q.async {
            guard var s = self.read(id) else { return }
            if error == nil, (200..<300).contains(code) {
                self.finished(id: id, name: name)
                return
            }
            var said = ""
            if let b = body, let o = try? JSONSerialization.jsonObject(with: b) as? [String: Any], let e = o["error"] as? String { said = e }
            if code == 403 || code == 400 || code == 413 {
                // the test box won't take it as it is: wait for a new password (setKey) instead of trying again and again
                s["error"] = code == 403 ? "That isn't the test password (check it in Settings → Testing)." : (said.isEmpty ? "The test box said \(code)." : said)
                try? self.write(s, id)
                NSLog("%@", "ScoreAtlas tester upload: \(id) \(name) refused (\(code)) \(said)")
                return
            }
            // no connection, the app force-quit, the server busy or restarting: again in a minute
            NSLog("%@", "ScoreAtlas tester upload: \(id) \(name) again later (\(code) \(error?.localizedDescription ?? ""))")
            self.start(id: id, name: name, state: s, after: 60)
        }
    }

    func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {}

    // on q
    private func finished(id: String, name: String) {
        guard var s = read(id) else { return }
        var pending = (s["pending"] as? [String]) ?? []
        pending.removeAll { $0 == name }
        s["pending"] = pending
        if name != "@done" { try? FileManager.default.removeItem(at: dir(id).appendingPathComponent("files", isDirectory: true).appendingPathComponent(name)) }
        if pending.isEmpty {
            var sent = sentList()
            sent.append(["id": id, "at": Date().timeIntervalSince1970 * 1000, "seconds": s["seconds"] ?? 0])
            if sent.count > 10 { sent.removeFirst(sent.count - 10) }
            if let d = try? JSONSerialization.data(withJSONObject: sent) { try? d.write(to: root.appendingPathComponent("sent.json"), options: .atomic) }
            try? FileManager.default.removeItem(at: dir(id))
            NSLog("%@", "ScoreAtlas tester upload: \(id) sent")
        } else {
            try? write(s, id)
        }
    }

    // MARK: files (on q)

    private func ids() -> [String] {
        let all = (try? FileManager.default.contentsOfDirectory(atPath: root.path)) ?? []
        return all.filter { FileManager.default.fileExists(atPath: dir($0).appendingPathComponent("state.json").path) }.sorted()
    }

    private func read(_ id: String) -> [String: Any]? {
        guard let d = try? Data(contentsOf: dir(id).appendingPathComponent("state.json")) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    private func write(_ s: [String: Any], _ id: String) throws {
        try FileManager.default.createDirectory(at: dir(id), withIntermediateDirectories: true)
        let d = try JSONSerialization.data(withJSONObject: s.filter { !($0.value is NSNull) })
        try d.write(to: dir(id).appendingPathComponent("state.json"), options: .atomic)
    }

    private func sentList() -> [[String: Any]] {
        guard let d = try? Data(contentsOf: root.appendingPathComponent("sent.json")) else { return [] }
        return ((try? JSONSerialization.jsonObject(with: d)) as? [[String: Any]]) ?? []
    }
}
