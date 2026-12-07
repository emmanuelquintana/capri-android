// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "CapriCore",
    platforms: [.iOS(.v17), .macOS(.v13)],
    products: [.library(name: "CapriCore", targets: ["CapriCore"])],
    dependencies: [
        .package(url: "https://github.com/weichsel/ZIPFoundation.git", from: "0.9.19"),
        .package(url: "https://github.com/apple/swift-crypto.git", from: "3.0.0"),
    ],
    targets: [
        .target(name: "CapriCore", dependencies: [
            .product(name: "ZIPFoundation", package: "ZIPFoundation"),
            .product(name: "Crypto", package: "swift-crypto", condition: .when(platforms: [.linux])),
        ]),
        .testTarget(name: "CapriCoreTests", dependencies: ["CapriCore", .product(name: "ZIPFoundation", package: "ZIPFoundation")]),
    ]
)
