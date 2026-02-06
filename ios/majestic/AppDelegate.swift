import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import HealthKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)

    factory.startReactNative(
      withModuleName: "majesticHealth",
      in: window,
      launchOptions: launchOptions
    )

    return true
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    // Configure Metro bundler IP address for physical device
    // Use your Mac's IP address instead of localhost
    let ipAddress = "192.168.1.2"
    let port = "8081"
    let bundleRoot = "index"
    
    // Construct Metro URL directly
    if let metroURL = URL(string: "http://\(ipAddress):\(port)/\(bundleRoot).bundle?platform=ios&dev=true") {
      return metroURL
    }
    
    // Fallback to bundle URL provider
    let bundleURLProvider = RCTBundleURLProvider.sharedSettings()
    bundleURLProvider.jsLocation = ipAddress
    if let metroURL = bundleURLProvider.jsBundleURL(forBundleRoot: bundleRoot) {
      return metroURL
    }
    
    // Final fallback to local bundle file
    return Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
