// swift-tools-version: 5.9
import PackageDescription
// the iPad's note listener (TranskunEngine.swift, untouched) as a program for the Mac: mac.sh puts the engine and its model beside main.swift
let package = Package(name: "notes", platforms: [.macOS(.v13)], targets: [.executableTarget(name: "notes", path: "Sources/notes", resources: [.copy("transkun.mlpackage"), .copy("transkun-front.bin")])])
