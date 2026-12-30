import UIKit
import XCTest

@testable import FlustPrivacy

// iOS itself is not here: a long press on the icon is checked by hand
// (docs/development/manual-checklist.md#ios).
final class IconActionTests: XCTestCase {
  override func setUp() {
    super.setUp()
    _ = IconAction.take()
  }

  func testTheActionShowsItsLabelAndHoldsNothingElse() {
    let item = IconAction.item(label: "Breathe")

    XCTAssertEqual(item.localizedTitle, "Breathe")
    XCTAssertNil(item.localizedSubtitle)
    XCTAssertNil(item.userInfo)
    XCTAssertNotNil(item.icon)
  }

  func testATapIsToldThenTakenOnceWithItsTime() throws {
    let before = ElapsedClock.milliseconds()
    let told = expectation(forNotification: IconAction.tapped, object: nil)

    XCTAssertTrue(IconAction.receive(IconAction.item(label: "Breathe")))

    wait(for: [told], timeout: 1)
    let tappedAt = try XCTUnwrap(IconAction.take())
    XCTAssertGreaterThanOrEqual(tappedAt, before)
    XCTAssertLessThanOrEqual(tappedAt, ElapsedClock.milliseconds())
    XCTAssertNil(IconAction.take())
  }

  func testAnUnknownActionIsRefused() {
    let other = UIApplicationShortcutItem(type: "other", localizedTitle: "Other")

    XCTAssertFalse(IconAction.receive(other))
    XCTAssertNil(IconAction.take())
  }
}
