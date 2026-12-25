import UIKit
import WebKit
import Capacitor
#if DEBUG
import CryptoKit
#endif

// ScoreAtlas's one screen: the web app (in public/) in Capacitor's web view, plus what only the app itself can do:
// open files sent to ScoreAtlas (Files, AirDrop, Mail), and keep the screen on while the music is up.
class ScoreAtlasViewController: CAPBridgeViewController, WKScriptMessageHandler {
    private var pageReady = false
    private var waiting: [(URL, String)] = []

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        // the stand behind the pages (--stand in styles.css), so that nothing flashes while the app opens, by day or by night
        let stand = UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 11 / 255, green: 11 / 255, blue: 13 / 255, alpha: 1) : UIColor(red: 232 / 255, green: 232 / 255, blue: 236 / 255, alpha: 1) }
        for v in [view, bridge?.webView, bridge?.webView?.scrollView] { v?.backgroundColor = stand }
        // messages from the web app: { ready: true } once it can open files, { keepAwake: Bool }
        bridge?.webView?.configuration.userContentController.add(self, name: "scoreAtlas")
        #if DEBUG
        dev?.tell = { [weak self] status in
            self?.bridge?.webView?.evaluateJavaScript("window.scoreAtlasDev && window.scoreAtlasDev(\(status))", completionHandler: nil)
        }
        #endif
        UIApplication.shared.isIdleTimerDisabled = true // the screen stays on (the web app can change this in Settings)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let awake = body["keepAwake"] as? Bool { UIApplication.shared.isIdleTimerDisabled = awake }
        if body["ready"] as? Bool == true {
            pageReady = true
            let files = waiting
            waiting = []
            for (url, name) in files { hand(url, name) }
            // the page offers the scanner only when this app may use the camera (iPadOS closes an app that asks without saying why)
            if Bundle.main.object(forInfoDictionaryKey: "NSCameraUsageDescription") != nil {
                bridge?.webView?.evaluateJavaScript("window.scoreAtlasCamera && window.scoreAtlasCamera()", completionHandler: nil)
            }
            #if DEBUG
            // ScoreAtlasDev (Xcode's Run button, app ID ending in ".dev") is the tester build: it may send its sessions to
            // the private test box (Settings → Testing). An archived build for the App Store is a Release build with the
            // store's app ID and never does; a Run build still under the store's ID doesn't either.
            if Bundle.main.bundleIdentifier?.hasSuffix(".dev") == true {
                bridge?.webView?.evaluateJavaScript("window.scoreAtlasTester && window.scoreAtlasTester(true)", completionHandler: nil)
                dev?.started()
                dev?.check()
            }
            #endif
        }
        #if DEBUG
        if body["dev"] as? String == "check" { dev?.check(asked: true) }
        if body["dev"] as? String == "use", pageReady, let folder = dev?.folder() { // asked for only while nothing is followed; once
            pageReady = false
            setServerBasePath(path: folder.path)
        }
        #endif
    }

    #if DEBUG
    private lazy var dev: DevUpdate? = Bundle.main.bundleIdentifier?.hasSuffix(".dev") == true ? DevUpdate() : nil

    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        if let folder = dev?.folder() { descriptor.appLocation = folder }
        return descriptor
    }

    func cameBack() { if pageReady { dev?.check() } }
    #endif

    // A file sent to ScoreAtlas: copied where the web view may read it, then handed to the web app
    func open(_ url: URL) {
        let reading = url.startAccessingSecurityScopedResource()
        defer { if reading { url.stopAccessingSecurityScopedResource() } }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Opened", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let name = url.lastPathComponent
        let copy = folder.appendingPathComponent(UUID().uuidString + "-" + name)
        do { try FileManager.default.copyItem(at: url, to: copy) } catch { return }
        if pageReady { hand(copy, name) } else { waiting.append((copy, name)) }
    }

    private func hand(_ url: URL, _ name: String) {
        let quote = { (s: String) -> String in
            let data = try? JSONSerialization.data(withJSONObject: [s])
            let text = data.flatMap { String(data: $0, encoding: .utf8) } ?? "[\"\"]"
            return String(text.dropFirst().dropLast())
        }
        bridge?.webView?.evaluateJavaScript("window.scoreAtlasOpen(\(quote(url.absoluteString)), \(quote(name)))", completionHandler: nil)
    }
}

#if DEBUG
// ScoreAtlasDev brings its web part (everything but the Swift code) up to date by itself, so a test build needs no Xcode.
// tools/dev_release.mjs puts a build on the repository's dev-build branch: dev.json (its number, sw.js's cache version, what
// changed, every file's SHA-256) and the files, each named by its SHA-256. Only what differs is downloaded and every file is
// checked; the build is used from the next start or when the page asks. A build that never got its page ready is not used
// again until another one is there or the owner taps "Check for updates": the app then runs what Xcode built in. What Xcode
// built in is also used once its cache version is higher. Not in the App Store app: this is only in Run builds.
@MainActor final class DevUpdate {
    struct Build: Codable { let number: Int, cache: Int; let date: String; let notes: [String]; let files: [String: String] }
    var tell: (String) -> Void = { _ in }
    private let feed: URL, builtIn: URL, home: URL, keep: UserDefaults
    private var running: Build?, busy = false, lastCheck = Date.distantPast

    init(feed: URL = URL(string: "https://raw.githubusercontent.com/Atlas619/ScoreAtlas/dev-build/")!,
         builtIn: URL = Bundle.main.resourceURL!.appendingPathComponent("public", isDirectory: true),
         home: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("DevUpdate", isDirectory: true),
         keep: UserDefaults = .standard) {
        self.feed = feed; self.builtIn = builtIn; self.home = home; self.keep = keep
    }

    // The folder to run from now on (nil: what Xcode built in)
    func folder() -> URL? {
        running = nil
        guard let next = kept(), next.cache >= builtInCache, !neverStarted(next) else { return nil }
        running = next
        keep.set(next.number, forKey: "devTried")
        return place(next)
    }

    func started() { if let running { keep.set(running.number, forKey: "devStarted") } }

    // Looks for a newer build and downloads it. asked: the owner tapped the button (also gives a build that didn't start another try)
    func check(asked: Bool = false) {
        if asked { keep.removeObject(forKey: "devTried") }
        guard !busy, asked || Date().timeIntervalSince(lastCheck) > 600 else { return report() }
        busy = true; lastCheck = Date(); report()
        Task {
            var problem: String?
            do { try await fetchNewest() } catch { problem = error.localizedDescription }
            busy = false
            report(problem)
        }
    }

    private func fetchNewest() async throws {
        let data = try await get("dev.json"), next = try JSONDecoder().decode(Build.self, from: data)
        guard next.number > (kept()?.number ?? 0), next.cache >= builtInCache else { return }
        let files = FileManager.default, making = home.appendingPathComponent("making", isDirectory: true)
        // (what an interrupted download already brought, the build used so far, what Xcode built in: GitHub gives only so many files an hour)
        let from = [making, kept().map(place), builtIn].compactMap { $0 }
        for (path, sum) in next.files {
            guard !path.hasPrefix("/"), !path.split(separator: "/").contains("..") else { throw Problem(text: "a file name in the update isn't allowed: \(path)") }
            let to = making.appendingPathComponent(path)
            try files.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
            if let old = from.lazy.compactMap({ try? Data(contentsOf: $0.appendingPathComponent(path)) }).first(where: { Self.sum($0) == sum }) { try old.write(to: to); continue }
            let new = try await get("f/\(sum)")
            guard Self.sum(new) == sum else { throw Problem(text: "\(path) didn't arrive whole") }
            try new.write(to: to)
        }
        guard next.files["index.html"] != nil else { throw Problem(text: "the update has no index.html") }
        try data.write(to: making.appendingPathComponent("dev.json"))
        try files.moveItem(at: making, to: place(next))
        for name in try files.contentsOfDirectory(atPath: home.path) where name != String(next.number) && name != running.map({ String($0.number) }) {
            try? files.removeItem(at: home.appendingPathComponent(name))
        }
    }

    private func place(_ build: Build) -> URL { home.appendingPathComponent(String(build.number), isDirectory: true) }
    private func neverStarted(_ build: Build) -> Bool { keep.integer(forKey: "devTried") == build.number && keep.integer(forKey: "devStarted") != build.number }
    private func kept() -> Build? {
        ((try? FileManager.default.contentsOfDirectory(atPath: home.path)) ?? []).compactMap(Int.init).max().flatMap { number in
            (try? Data(contentsOf: home.appendingPathComponent("\(number)/dev.json"))).flatMap { try? JSONDecoder().decode(Build.self, from: $0) }
        }
    }
    private lazy var builtInCache: Int = {
        let data = try? Data(contentsOf: builtIn.appendingPathComponent("build.json"))
        return data.flatMap { try? JSONDecoder().decode([String: Int].self, from: $0) }?["cache"] ?? 0
    }()

    private func get(_ path: String) async throws -> Data {
        var request = URLRequest(url: feed.appendingPathComponent(path))
        request.cachePolicy = .reloadIgnoringLocalCacheData
        let (data, answer) = try await URLSession.shared.data(for: request)
        let status = (answer as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else { throw Problem(text: status == 429 ? "GitHub gives no more files for now. Try again in an hour; what came is kept" : "GitHub didn't give \(path) (\(status))") }
        return data
    }
    private static func sum(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }
    struct Problem: LocalizedError { let text: String; var errorDescription: String? { text } }

    // For the page (Settings → Testing): what runs, what is ready, what went wrong
    private func report(_ problem: String? = nil) {
        func about(_ build: Build?) -> Any { build.map { ["number": $0.number, "date": $0.date, "notes": $0.notes] as [String: Any] } ?? NSNull() }
        let newest = kept(), ready = newest.map { $0.number > (running?.number ?? 0) && $0.cache >= builtInCache } == true
        let status: [String: Any] = ["checking": busy, "running": about(running), "builtIn": builtInCache, "problem": problem as Any? ?? NSNull(),
                                     "next": about(ready && !neverStarted(newest!) ? newest : nil), "failed": ready && neverStarted(newest!) ? newest!.number : 0]
        if let data = try? JSONSerialization.data(withJSONObject: status), let text = String(data: data, encoding: .utf8) { tell(text) }
    }
}
#endif

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let screen = ScoreAtlasViewController()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = screen
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        // opened by tapping a file (ScoreAtlas wasn't running yet)
        for context in connectionOptions.urlContexts where context.url.isFileURL { screen.open(context.url) }
    }

    #if DEBUG
    func sceneWillEnterForeground(_ scene: UIScene) { screen.cameBack() }
    #endif

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts where context.url.isFileURL { screen.open(context.url) }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
