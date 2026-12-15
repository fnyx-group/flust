import UIKit

// Ends once, with the chosen files or nil, whether the person picks, cancels or swipes the dialog
// away. A dialog closed by the app rather than by the person tells nothing, so flust never closes
// a sheet under it: the export starts once its confirmation is gone.
final class DocumentDialog: NSObject, UIDocumentPickerDelegate,
  UIAdaptivePresentationControllerDelegate
{
  private let done: ([URL]?) -> Void
  private var ended = false

  init(_ picker: UIDocumentPickerViewController, done: @escaping ([URL]?) -> Void) {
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
    guard !ended else { return }
    ended = true
    done(urls)
  }
}
