import ExpoModulesCore
import UIKit

// The system's document dialog. One given up for want of showing in time closes as soon as it
// shows, and tells nothing. One that leaves the screen without a word to its delegate, such as when
// the system's dialog service ends, says so a second later, once a choice that comes as it closes
// has had time to arrive.
final class DocumentPicker: UIDocumentPickerViewController {
  // Set once UIKit has shown it.
  var shown = false
  var onGone: (() -> Void)?
  private var abandoned = false

  func abandon() {
    abandoned = true
    delegate = nil
    onGone = nil
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    if abandoned { dismiss(animated: false) }
  }

  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    let gone = onGone
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
      if let self, self.viewIfLoaded?.window != nil { return }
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
  }

  private func gone() {
    guard let vanished else { return }
    done = nil
    self.vanished = nil
    vanished()
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    end(urls)
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    end(nil)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    end(nil)
  }

  private func end(_ urls: [URL]?) {
    guard let done else { return }
    self.done = nil
    vanished = nil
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

  var isOpen: Bool { promise != nil }

  func settle(_ body: (Promise) -> Void) -> Bool {
    guard let promise else { return false }
    self.promise = nil
    dialog = nil
    body(promise)
    return true
  }
}
