import ExpoModulesCore
import UIKit

// CLOCK_MONOTONIC_RAW keeps counting while the phone sleeps, unlike the uptime clock behind
// performance.now(), and changing the date and time does not move it.
public class FlustPrivacyModule: Module {
  // The alternate icon that plugins/with-discreet-identity.ts adds to the asset catalog.
  private static let discreetIcon = "NotebookIcon"

  public func definition() -> ModuleDefinition {
    Name("FlustPrivacy")

    Function("elapsedMs") { () -> Double in
      Double(clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)) / 1_000_000
    }

    // The icon the home screen shows, "default" or "discreet". Only the icon changes on iOS: the
    // name under it stays (docs/decisions/0060-discreet-mode.md). Nil where alternate icons are
    // not supported, so the discreet mode is not offered.
    AsyncFunction("identity") { () -> String? in
      guard UIApplication.shared.supportsAlternateIcons else { return nil }
      return UIApplication.shared.alternateIconName == Self.discreetIcon ? "discreet" : "default"
    }.runOnQueue(.main)

    // iOS tells the person itself that the icon changed.
    AsyncFunction("setIdentity") { (wire: String, promise: Promise) in
      let name: String?
      switch wire {
      case "default": name = nil
      case "discreet": name = Self.discreetIcon
      default:
        promise.reject("ERR_IDENTITY", "Unknown identity: \(wire)")
        return
      }
      guard UIApplication.shared.supportsAlternateIcons else {
        promise.reject("ERR_IDENTITY", "Alternate icons are not supported")
        return
      }
      UIApplication.shared.setAlternateIconName(name) { error in
        if let error = error {
          promise.reject("ERR_IDENTITY", error.localizedDescription)
        } else {
          promise.resolve()
        }
      }
    }.runOnQueue(.main)
  }
}
