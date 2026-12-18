// swift-tools-version: 5.9
import PackageDescription

// ScoreAtlasDev's background sending of test sessions (a URLSession iOS keeps running with the app closed). Wired into
// the app by `npx cap sync ios` (native/package.json lists this folder), so the Xcode project itself never changes. In the
// App Store app it does nothing: every call is refused unless the app ID ends in ".dev".
let package = Package(
    name: "ScoreatlasTesterUpload",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "ScoreatlasTesterUpload", targets: ["TesterUploadPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "TesterUploadPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "Sources/TesterUploadPlugin"
        )
    ]
)
