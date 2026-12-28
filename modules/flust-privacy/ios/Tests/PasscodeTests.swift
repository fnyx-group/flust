import LocalAuthentication
import XCTest

@testable import FlustPrivacy

// What iOS answers is a stand-in here. A phone without a passcode is checked by hand
// (docs/development/manual-checklist.md#ios).
final class PasscodeTests: XCTestCase {
  private final class FakeContext: LAContext {
    var refusal: NSError?

    override func canEvaluatePolicy(_ policy: LAPolicy, error: NSErrorPointer) -> Bool {
      error?.pointee = refusal
      return refusal == nil
    }
  }

  private func isNotSet(refusedWith refusal: NSError?) -> Bool {
    let context = FakeContext()
    context.refusal = refusal
    return Passcode.isNotSet(context)
  }

  func testOnlyAMissingPasscodeCountsAsOne() {
    let codes: [LAError.Code] = [
      .biometryNotAvailable, .biometryNotEnrolled, .biometryLockout, .invalidContext,
      .notInteractive, .systemCancel,
    ]

    XCTAssertTrue(
      isNotSet(
        refusedWith: NSError(
          domain: LAError.errorDomain, code: LAError.Code.passcodeNotSet.rawValue)))
    for code in codes {
      XCTAssertFalse(
        isNotSet(refusedWith: NSError(domain: LAError.errorDomain, code: code.rawValue)))
    }
  }

  func testAnErrorFromElsewhereOrNoErrorDoesNot() {
    let code = LAError.Code.passcodeNotSet.rawValue

    XCTAssertFalse(isNotSet(refusedWith: NSError(domain: NSCocoaErrorDomain, code: code)))
    XCTAssertFalse(isNotSet(refusedWith: nil))
  }
}
