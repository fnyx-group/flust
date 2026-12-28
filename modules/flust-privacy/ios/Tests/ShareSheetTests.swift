import UIKit
import XCTest

@testable import FlustPrivacy

// Which screen is closed, with stand-ins for what presents what. That the system's sheet does close is
// checked on an iPhone (docs/development/manual-checklist.md#ios).
@MainActor
final class ShareSheetTests: XCTestCase {
  private final class Screen: UIViewController {
    var presenter: UIViewController?
    // What it presents, gone once it agrees to close it.
    var sheet: Sheet?
    var refusals = 0
    private(set) var closings = 0

    override var presentingViewController: UIViewController? { presenter }

    override func dismiss(animated: Bool, completion: (() -> Void)? = nil) {
      closings += 1
      if closings > refusals { sheet?.presenter = nil }
    }
  }

  private final class Sheet: UIActivityViewController {
    var presenter: UIViewController?
    var closing = false

    override var presentingViewController: UIViewController? { presenter }
    override var isBeingDismissed: Bool { closing }
  }

  // What waits for a moment to pass.
  private var waiting: [() -> Void] = []

  private func pass() {
    let now = waiting
    waiting = []
    now.forEach { $0() }
  }

  private func close(under front: UIViewController?) {
    ShareSheet.close(under: front) { self.waiting.append($0) }
  }

  private func present(over report: Screen) -> Sheet {
    let sheet = Sheet(activityItems: ["report"], applicationActivities: nil)
    sheet.presenter = report
    report.sheet = sheet
    return sheet
  }

  func testClosesTheSheetFromTheScreenThatPresentedIt() {
    let report = Screen()
    let sheet = present(over: report)

    close(under: sheet)
    pass()

    XCTAssertEqual(report.closings, 1)
    XCTAssertTrue(waiting.isEmpty)
  }

  func testClosesItWithWhatItOpened() {
    let report = Screen()
    let mail = Screen()
    mail.presenter = present(over: report)

    close(under: mail)

    XCTAssertEqual(report.closings, 1)
    XCTAssertEqual(mail.closings, 0)
  }

  // As while it is still opening: it would stay over the lock screen, hidden, and take its touches.
  func testAsksAgainUntilTheSheetIsClosed() {
    let report = Screen()
    report.refusals = 3
    let sheet = present(over: report)

    close(under: sheet)
    for _ in 1...10 { pass() }

    XCTAssertEqual(report.closings, 4)
    XCTAssertTrue(waiting.isEmpty)
  }

  func testWaitsForASheetThatIsClosingAlready() {
    let report = Screen()
    let sheet = present(over: report)
    sheet.closing = true

    close(under: sheet)
    XCTAssertEqual(report.closings, 0)
    XCTAssertEqual(waiting.count, 1)

    sheet.closing = false
    pass()
    XCTAssertEqual(report.closings, 1)
  }

  func testClosesNothingElse() {
    let report = Screen()
    let other = Screen()
    other.presenter = report

    close(under: other)
    close(under: nil)

    XCTAssertEqual(report.closings + other.closings, 0)
    XCTAssertTrue(waiting.isEmpty)
  }
}
