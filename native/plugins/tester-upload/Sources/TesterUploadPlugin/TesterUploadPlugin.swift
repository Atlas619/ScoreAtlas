import Foundation
import Capacitor

// The page's way in to background sending (window.Capacitor.Plugins.TesterUpload; tester.js uses it when status()
// says enabled). ScoreAtlasDev only: in any app whose ID doesn't end in ".dev" (the App Store app) every call is refused
// and nothing is created.
//   status()  { enabled, sessions: [{ id, left, total, seconds, error }], sent: [{ id, at, seconds }] }
//   add({ id, name, data })        one file of a finished session (base64), copied into the app's own folder
//   submit({ id, url, key, manifest })  hands the session to iOS: every file and the manifest are uploaded by the
//             system, with the app in the background or closed (a force-quit stops them until the app opens again)
//   setKey({ key })  a new test password for sessions the test box refused
@objc(TesterUploadPlugin)
public class TesterUploadPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TesterUploadPlugin"
    public let jsName = "TesterUpload"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "add", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submit", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKey", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        if TesterUploader.enabled { TesterUploader.shared.resume() }
    }

    @objc func status(_ call: CAPPluginCall) {
        guard TesterUploader.enabled else { call.resolve(["enabled": false]); return }
        TesterUploader.shared.status { call.resolve($0) }
    }

    @objc func add(_ call: CAPPluginCall) {
        guard TesterUploader.enabled else { call.reject("Background sending is only in ScoreAtlasDev"); return }
        guard let id = call.getString("id"), let name = call.getString("name"), let text = call.getString("data"),
              let data = Data(base64Encoded: text) else { call.reject("Send id, name and data"); return }
        TesterUploader.shared.add(id: id, name: name, data: data) { error in
            if let error = error { call.reject(error) } else { call.resolve() }
        }
    }

    @objc func submit(_ call: CAPPluginCall) {
        guard TesterUploader.enabled else { call.reject("Background sending is only in ScoreAtlasDev"); return }
        guard let id = call.getString("id"), let url = call.getString("url"), let key = call.getString("key"),
              let manifest = call.getString("manifest") else { call.reject("Send id, url, key and manifest"); return }
        TesterUploader.shared.submit(id: id, url: url, key: key, manifest: manifest) { error in
            if let error = error { call.reject(error) } else { call.resolve() }
        }
    }

    @objc func setKey(_ call: CAPPluginCall) {
        guard TesterUploader.enabled else { call.reject("Background sending is only in ScoreAtlasDev"); return }
        TesterUploader.shared.setKey(call.getString("key") ?? "")
        call.resolve()
    }
}
