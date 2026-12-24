// notes SOUND.s16 FROM TO STEP: what the listener hears at every moment (16-bit mono sound at 44.1 kHz) -> one JSON line a moment: time, seconds it took, [onset, key, ...] in the recording's time
import Foundation
let a = CommandLine.arguments, raw = try Data(contentsOf: URL(fileURLWithPath: a[1])), engine = TranskunEngine(), ready = try engine.start()
print("{\"ready\": \(ready.seconds), \"load\": \(ready.loadSeconds), \"fft\": \"\(ready.fft)\", \"frames\": \(TranskunEngine.frames)}")
for t in stride(from: Double(a[2])!, through: Double(a[3])!, by: Double(a[4])!) {
    let end = min(Int(t * Double(TranskunEngine.fs)), raw.count / 2), from = max(0, end - TranskunEngine.clip)
    engine.reset(); engine.push(raw.subdata(in: from * 2 ..< end * 2)); let h = try engine.listen(); var out = [String]()
    let zero = Double(end - TranskunEngine.clip) / Double(TranskunEngine.fs)
    for i in stride(from: 0, to: h.notes.count, by: 3) { out.append(String(format: "[%.4f, %.0f]", h.notes[i] + zero, h.notes[i + 1])) }
    print("{\"t\": \(t), \"took\": \(h.seconds), \"notes\": [\(out.joined(separator: ", "))]}")
}
