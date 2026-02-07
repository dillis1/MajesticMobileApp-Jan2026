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
    // Use RCTBundleURLProvider as primary method - it handles IP detection automatically
    // This allows the Dev Menu to configure the IP if needed
    let bundleURLProvider = RCTBundleURLProvider.sharedSettings()
    
    // Set the current IP address (can be configured via Dev Menu after app loads)
    // Current IP detected: 172.20.10.12 (hotspot)
    bundleURLProvider.jsLocation = "172.20.10.12"
    
    // Get bundle URL from provider (handles all URL construction properly)
    if let metroURL = bundleURLProvider.jsBundleURL(forBundleRoot: "index") {
      return metroURL
    }
    
    // Fallback to local bundle file if Metro is unavailable
    return Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
