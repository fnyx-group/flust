import UIKit
import XCTest

@testable import FlustBackup

// How a dialog ends when flust locks, without a dialog: a stand-in says where it was each time flust
// closes it. That the system's dialog does close is checked on an iPhone
// (docs/development/manual-checklist.md#ios).
@MainActor
final class DocumentDialogTests: XCTestCase {
  private var ends: [String] = []
  private var closings = 0

  // `places` says where the dialog is at each closing, the last one for good.
  private func makeDialog(_ places: [Whereabouts], wait: TimeInterval = 0.05) -> DocumentDialog {
    let dialog = DocumentDialog(
      done: { urls in self.ends.append(urls == nil ? "cancelled" : "chosen") },
      vanished: { self.ends.append("vanished") })
    dialog.closeWait = wait
    dialog.closePicker = {
      self.closings += 1
      return places[min(self.closings, places.count) - 1]
    }
    return dialog
  }

  // Far longer than the closings of a test take.
  private func letTheWaitsPass() {
    let passed = expectation(description: "The waits have passed")
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { passed.fulfill() }
    wait(for: [passed], timeout: 10)
  }

  func testADialogThatNeverShowedEndsAsCancelledOnce() {
    let dialog = makeDialog([.neverShown])

    dialog.close()
    dialog.close()
    dialog.gone()

    XCTAssertEqual(ends, ["cancelled"])
    XCTAssertFalse(dialog.takesPicker)
  }

  // UIKit may take a dialog away before it has shown, which looks like a presentation it refused.
  func testAClosingDialogTakesNoNewPicker() {
    let dialog = makeDialog([.there])
    XCTAssertTrue(dialog.takesPicker)

    dialog.close()

    XCTAssertTrue(dialog.isOpen)
    XCTAssertFalse(dialog.takesPicker)
  }

  // Nothing says that it has gone: the wait that starts with the closing ends it.
  func testAClosedDialogEndsAsVanishedWithoutAWordFromUIKit() {
    let dialog = makeDialog([.there, .gone])

    dialog.close()
    XCTAssertEqual(ends, [])
    letTheWaitsPass()

    XCTAssertEqual(ends, ["vanished"])
    XCTAssertFalse(dialog.isOpen)
  }

  func testADialogStillThereIsClosedAgainBeforeTheCallEnds() {
    let dialog = makeDialog([.there, .there, .gone])
    var endsAtEachClosing: [Int] = []
    let closePicker = dialog.closePicker
    dialog.closePicker = {
      endsAtEachClosing.append(self.ends.count)
      return closePicker?() ?? .gone
    }

    dialog.close()
    letTheWaitsPass()

    XCTAssertEqual(endsAtEachClosing, [0, 0, 0])
    XCTAssertEqual(ends, ["vanished"])
  }

  func testADialogThatNeverGoesStillEndsTheCall() {
    let dialog = makeDialog([.there])

    dialog.close()
    letTheWaitsPass()

    XCTAssertEqual(closings, 4)
    XCTAssertEqual(ends, ["vanished"])
  }

  func testLockingTwiceClosesOnce() {
    let dialog = makeDialog([.there], wait: 60)

    dialog.close()
    dialog.close()

    XCTAssertEqual(closings, 1)
  }

  // The person may have saved just before: nothing says that they did not.
  func testAnEmptyAnswerWhileClosingIsNotACancellation() {
    let dialog = makeDialog([.there, .gone])

    dialog.close()
    dialog.answer(nil)
    dialog.answer([])
    dialog.presentationControllerDidDismiss(
      UIPresentationController(presentedViewController: UIViewController(), presenting: nil))
    XCTAssertEqual(ends, [])
    letTheWaitsPass()

    XCTAssertEqual(ends, ["vanished"])
  }

  func testAFileChosenJustBeforeTheClosingStillCounts() {
    let dialog = makeDialog([.there, .gone])

    dialog.close()
    dialog.answer([URL(fileURLWithPath: "/saved")])
    letTheWaitsPass()

    XCTAssertEqual(ends, ["chosen"])
  }

  func testADialogThatHasEndedIsNotClosed() {
    let dialog = makeDialog([.there])

    dialog.answer(nil)
    dialog.close()

    XCTAssertEqual(closings, 0)
    XCTAssertEqual(ends, ["cancelled"])
  }
}
