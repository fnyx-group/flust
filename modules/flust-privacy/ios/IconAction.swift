import ExpoModulesCore
import UIKit

// The one action that a long press on flust's icon offers, and a tap on it until JavaScript takes it,
// once (docs/decisions/0073-urge-from-the-icon.md). Only iOS hands over the action: it carries no
// data, and no link or other app can stand in for it. The tap keeps its time, on ElapsedClock, so that
// JavaScript drops one that has waited too long. Used on the main queue alone.
enum IconAction {
  static let type = "breathe"
  static let tapped = Notification.Name("org.fnyxgroup.flust.iconTapped")

  private static var tappedAt: Double?

  // An icon of the system, in place of any drawing of flust.
  static func item(label: String) -> UIApplicationShortcutItem {
    UIApplicationShortcutItem(
      type: type,
      localizedTitle: label,
      localizedSubtitle: nil,
      icon: UIApplicationShortcutIcon(systemImageName: "wind"),
      userInfo: nil
    )
  }

  // False for an action that flust does not know.
  static func receive(_ item: UIApplicationShortcutItem) -> Bool {
    guard item.type == type else { return false }
    tappedAt = ElapsedClock.milliseconds()
    NotificationCenter.default.post(name: tapped, object: nil)
    return true
  }

  static func take() -> Double? {
    defer { tappedAt = nil }
    return tappedAt
  }
}

// iOS gives the action to the scene, and Expo hands it to its subscribers, both when it starts flust
// and when flust was already there.
public class IconActionSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    completionHandler(IconAction.receive(shortcutItem))
  }
}
