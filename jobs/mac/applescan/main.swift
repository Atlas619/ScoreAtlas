// applescan IN.jpg OUT-plain.jpg OUT.jpg: a photo through Apple's own document scanning: Vision finds the page, Core Image makes it straight (plain) and then clean (CIDocumentEnhancer)
import CoreImage; import Foundation; import Vision
let a = CommandLine.arguments, ctx = CIContext(), space = CGColorSpace(name: CGColorSpace.sRGB)!
guard let im = CIImage(contentsOf: URL(fileURLWithPath: a[1]), options: [.applyOrientationProperty: true]) else { print("{\"error\":\"unreadable\"}"); exit(1) }
let t = Date(), req = VNDetectDocumentSegmentationRequest(); try VNImageRequestHandler(ciImage: im, options: [:]).perform([req])
guard let r = req.results?.first else { print("{\"found\":false}"); exit(0) }
let W = im.extent.width, H = im.extent.height; func v(_ p: CGPoint) -> CIVector { CIVector(x: p.x * W, y: p.y * H) }
let flat = im.transformed(by: CGAffineTransform(translationX: -im.extent.minX, y: -im.extent.minY)).applyingFilter("CIPerspectiveCorrection", parameters: ["inputTopLeft": v(r.topLeft), "inputTopRight": v(r.topRight), "inputBottomRight": v(r.bottomRight), "inputBottomLeft": v(r.bottomLeft)])
let clean = flat.applyingFilter("CIDocumentEnhancer")
for (i, o) in [(flat, a[2]), (clean.cropped(to: flat.extent), a[3])] { try ctx.writeJPEGRepresentation(of: i, to: URL(fileURLWithPath: o), colorSpace: space, options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.92]) }
let c = [r.topLeft, r.topRight, r.bottomRight, r.bottomLeft].map { "[\($0.x),\(1 - $0.y)]" }.joined(separator: ",")
print("{\"found\":true,\"score\":\(r.confidence),\"corners\":[\(c)],\"w\":\(Int(flat.extent.width)),\"h\":\(Int(flat.extent.height)),\"ms\":\(Int(Date().timeIntervalSince(t) * 1000))}")
