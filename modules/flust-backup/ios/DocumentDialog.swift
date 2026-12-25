import ExpoModulesCore
import UIKit

// How long a choice that comes as a dialog closes, even from a slow provider, has to arrive.
private let goneAfter: TimeInterval = 10

// Where a dialog was when flust closed it.
enum Whereabouts { case neverShown, there, gone }

// The system's document dialog. One given up for want of showing in time closes as soon as it
// shows, and tells nothing. One that is no longer presented without a word to its delegate, such
// as when the system's dialog service ends, says so once goneAfter has passed. A screen that only
// covers it, such as a provider's sign in, leaves it presented, so it says nothing then.
final class DocumentPicker: UIDocumentPickerViewController {
  // Set once UIKit has shown it.
  var shown = false
  var onGone: (() -> Void)?
  private var abandoned = false
  private var closing = false

  func abandon() {
    abandoned = true
    delegate = nil
    onGone = nil
  }

  // Closes the dialog with whatever covers it, and tells where it was. One that never showed is given
  // up. Hidden first, so that it cannot be used should UIKit refuse to close it, as it may while the
  // dialog is still opening or a swipe down is not finished: it then closes once it has appeared.
  func close() -> Whereabouts {
    guard isThere else {
      if shown || closing { return .gone }
      abandon()
      return .neverShown
    }
    closing = true
    viewIfLoaded?.isHidden = true
    presentingViewController?.dismiss(animated: false)
    return .there
  }

  private var isThere: Bool {
    presentingViewController != nil || viewIfLoaded?.window != nil || isBeingPresented
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard abandoned || closing else { return }
    view.isHidden = true
    dismiss(animated: false)
  }

  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    let gone = onGone
    DispatchQueue.main.asyncAfter(deadline: .now() + goneAfter) { [weak self] in
      if let self, self.isThere { return }
      gone?()
    }
  }
}

// Ends once: with the chosen files or nil, whether the person picks, cancels or swipes the dialog
// away, or as vanished when the dialog left without a word, since whether the person chose then
// is not known. flust never closes a sheet under a dialog: the export starts once its
// confirmation is gone.
final class DocumentDialog: NSObject, UIDocumentPickerDelegate,
  UIAdaptivePresentationControllerDelegate
{
  // Let go once either is called, with what they hold, such as the export to compare.
  private var done: (([URL]?) -> Void)?
  private var vanished: (() -> Void)?
  // Set once flust closes the dialog, until the call ends.
  private var closing = false
  // Closes the dialog of the current try.
  var closePicker: (() -> Whereabouts)?
  var closeWait = goneAfter
  private static let closeAttempts = 3

  var isOpen: Bool { done != nil }
  // Nothing is presented for a dialog that flust is closing, even when UIKit took it away before it
  // had shown, which looks like a presentation it refused.
  var takesPicker: Bool { isOpen && !closing }

  init(done: @escaping ([URL]?) -> Void, vanished: @escaping () -> Void) {
    self.done = done
    self.vanished = vanished
    super.init()
  }

  // The dialog of the current try.
  func attach(_ picker: DocumentPicker) {
    picker.delegate = self
    picker.presentationController?.delegate = self
    picker.onGone = { [weak self] in self?.gone() }
    closePicker = { picker.close() }
  }

  // flust has locked. A dialog that never showed ends as cancelled. One that did ends as one that
  // left without a word, unless a choice still comes, since whether the person had just chosen is not
  // known. One that has given its answer is left to its read.
  func close() {
    guard takesPicker, let closePicker else { return }
    closing = true
    if closePicker() == .neverShown {
      finish(nil)
    } else {
      endOnceGone(attempt: 1)
    }
  }

  // UIKit may say nothing of a dialog the app closes, such as one that a provider's sign in covered,
  // so the wait starts here. One still there is closed again. The last attempt ends the call all the
  // same: the dialog is hidden, so nobody can use it.
  private func endOnceGone(attempt: Int) {
    DispatchQueue.main.asyncAfter(deadline: .now() + closeWait) {
      guard self.isOpen else { return }
      if self.closePicker?() == .there, attempt < Self.closeAttempts {
        self.endOnceGone(attempt: attempt + 1)
      } else {
        self.gone()
      }
    }
  }

  func gone() {
    guard let vanished else { return }
    done = nil
    self.vanished = nil
    closePicker = nil
    vanished()
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    answer(urls)
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    answer(nil)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    answer(nil)
  }

  // Closed by the person or by flust, an empty answer looks the same: once flust is closing the
  // dialog, it does not say that nothing was chosen, and the wait ends the call.
  func answer(_ urls: [URL]?) {
    if closing && urls?.first == nil { return }
    finish(urls)
  }

  private func finish(_ urls: [URL]?) {
    guard let done else { return }
    self.done = nil
    vanished = nil
    closePicker = nil
    done(urls)
  }
}

// One call of saveAs or pickBackup, settled once whichever of its endings comes first. Used on the
// main queue only. It keeps its dialog's delegate until then.
final class Call {
  var dialog: DocumentDialog?
  private var promise: Promise?

  init(_ promise: Promise) {
    self.promise = promise
  }

  func settle(_ body: (Promise) -> Void) -> Bool {
    guard let promise else { return false }
    self.promise = nil
    dialog = nil
    body(promise)
    return true
  }
}
