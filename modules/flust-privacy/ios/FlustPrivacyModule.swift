import ExpoModulesCore
import UIKit

// The clock of the lock's wait (ElapsedClock.swift), whether the phone has a passcode (Passcode.swift),
// the share sheet that the lock closes (ShareSheet.swift), the icon the home screen shows, and the
// action of a long press on it (IconAction.swift).
public class FlustPrivacyModule: Module {
  // The alternate icon that plugins/with-discreet-identity.ts adds to the asset catalog.
  private static let discreetIcon = "NotebookIcon"
  private static let iconTapEvent = "onIconTap"

  public func definition() -> ModuleDefinition {
    Name("FlustPrivacy")

    Events(Self.iconTapEvent)

    OnStartObserving {
      NotificationCenter.default.addObserver(
        self, selector: #selector(self.iconTapped), name: IconAction.tapped, object: nil)
    }

    OnStopObserving {
      NotificationCenter.default.removeObserver(self, name: IconAction.tapped, object: nil)
    }

    Function("elapsedMs") { () -> Double in
      ElapsedClock.milliseconds()
    }

    // Off the main queue: the answer comes from another process of the system.
    AsyncFunction("passcodeNotSet") { () -> Bool in
      Passcode.isNotSet()
    }

    // Called when flust locks: a share sheet left open would stay usable over the lock screen.
    AsyncFunction("closeShareSheet") { () -> Void in
      ShareSheet.close(under: self.appContext?.utilities?.currentViewController())
    }.runOnQueue(.main)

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

    // The action of a long press on the icon, whose label is in the language of flust. iOS shows it
    // with the icon that is on, so the discreet mode has nothing to change
    // (docs/decisions/0073-urge-from-the-icon.md).
    AsyncFunction("setIconAction") { (label: String) -> Void in
      UIApplication.shared.shortcutItems = [IconAction.item(label: label)]
    }.runOnQueue(.main)

    AsyncFunction("clearIconAction") { () -> Void in
      UIApplication.shared.shortcutItems = []
    }.runOnQueue(.main)

    // When that action was tapped, on the clock of elapsedMs, once. Nil when it was not.
    AsyncFunction("takeIconTap") { () -> Double? in
      IconAction.take()
    }.runOnQueue(.main)
  }

  // Without what was tapped: JavaScript takes it, whether it hears this or only starts later.
  @objc
  private func iconTapped() {
    sendEvent(Self.iconTapEvent)
  }
}
