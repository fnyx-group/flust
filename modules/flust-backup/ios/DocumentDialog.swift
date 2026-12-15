import ExpoModulesCore
import UIKit

// The system's document dialog. One given up for want of showing in time closes as soon as it
// shows, and tells nothing.
final class DocumentPicker: UIDocumentPickerViewController {
  // Set once UIKit has shown it.
  var shown = false
  private var abandoned = false

  func abandon() {
    abandoned = true
    delegate = nil
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    if abandoned { dismiss(animated: false) }
  }
}

// Ends once, with the chosen files or nil, whether the person picks, cancels or swipes the dialog
// away. A dialog closed by the app rather than by the person tells nothing, so flust never closes
// a sheet under it: the export starts once its confirmation is gone.
final class DocumentDialog: NSObject, UIDocumentPickerDelegate,
  UIAdaptivePresentationControllerDelegate
{
  // Let go once called, with what it holds, such as the export to compare.
  private var done: (([URL]?) -> Void)?

  init(done: @escaping ([URL]?) -> Void) {
    self.done = done
    super.init()
  }

  // The dialog of the current try.
  func attach(_ picker: DocumentPicker) {
    picker.delegate = self
    picker.presentationController?.delegate = self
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
