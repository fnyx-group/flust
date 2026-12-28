import UIKit

// The system's share sheet, which React Native presents over the screen of the error report. It is
// looked for from the screen in front down to the first one, since what it opened, such as a mail
// being written, shows over it. The screen that presented it closes it with all of that.
//
// UIKit can refuse without a word, as while the sheet is still opening. It is hidden first, so that
// its content cannot be used, but it would still take the touches meant for the lock screen: it is
// asked to close again until it has.
enum ShareSheet {
  typealias Later = (@escaping () -> Void) -> Void

  static let retryDelay = 0.1

  static func close(
    under front: UIViewController?,
    later: @escaping Later = { again in
      DispatchQueue.main.asyncAfter(deadline: .now() + retryDelay) { again() }
    }
  ) {
    var next = front
    while let controller = next {
      if let sheet = controller as? UIActivityViewController {
        close(sheet, later: later)
        return
      }
      next = controller.presentingViewController
    }
  }

  // Once the sheet is gone, no screen presents it any more, and nothing else is closed.
  private static func close(_ sheet: UIActivityViewController, later: @escaping Later) {
    guard let presenter = sheet.presentingViewController else { return }
    sheet.viewIfLoaded?.isHidden = true
    if !sheet.isBeingDismissed { presenter.dismiss(animated: false) }
    later { [weak sheet] in
      if let sheet { close(sheet, later: later) }
    }
  }
}
