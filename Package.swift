// swift-tools-version: 5.9
import PackageDescription

let package = Package(
  name: "Doodarium", platforms: [.macOS(.v13)],
  targets: [
    .executableTarget(name: "Dood"),
    .testTarget(name: "DoodTests", dependencies: ["Dood"]),
  ]
)
