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
    // Use RCTBundleURLProvider — it auto-detects the Metro host (or uses
    // whatever the Dev Menu's "Configure Bundler" has set). Do NOT hardcode
    // jsLocation here; it pins the app to one IP and breaks on network changes.
    let bundleURLProvider = RCTBundleURLProvider.sharedSettings()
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
