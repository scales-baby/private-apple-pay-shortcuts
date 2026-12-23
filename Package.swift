// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "BankAlertParser",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "BankAlertParser", targets: ["BankAlertParser"])],
    targets: [
        .target(name: "BankAlertParser", path: "swift/Sources/BankAlertParser"),
        .testTarget(name: "BankAlertParserTests", dependencies: ["BankAlertParser"], path: "swift/Tests/BankAlertParserTests"),
    ]
)
