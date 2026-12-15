import UIKit

// The system's document dialog, which closes as soon as it shows when its call has already ended
// for want of showing it in time.
final class DocumentPicker: UIDocumentPickerViewController {
  var abandoned = false
  // Set once UIKit has shown it, so that it is never presented again.
  var shown = false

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

  init(_ picker: DocumentPicker, done: @escaping ([URL]?) -> Void) {
    self.done = done
    super.init()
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
