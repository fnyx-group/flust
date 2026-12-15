import UIKit

// The system's document dialog, which also says when it is gone. A dialog closed by the app rather
// than by the person, such as with a sheet under it, sends its delegate nothing.
final class DocumentPicker: UIDocumentPickerViewController {
  var gone: (() -> Void)?

  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    // Only once it is no longer presented, and on the next turn, so that a choice the delegate
    // receives as the dialog closes comes first.
    guard presentingViewController == nil else { return }
    DispatchQueue.main.async { [gone] in gone?() }
  }
}

// Ends once, with the chosen files or nil, whether the person picks, cancels or swipes the dialog
// away, or the dialog is gone without a word.
final class DocumentDialog: NSObject, UIDocumentPickerDelegate,
  UIAdaptivePresentationControllerDelegate
{
  private let done: ([URL]?) -> Void
  private var ended = false

  init(_ picker: DocumentPicker, done: @escaping ([URL]?) -> Void) {
    self.done = done
    super.init()
    picker.delegate = self
    picker.presentationController?.delegate = self
    picker.gone = { [weak self] in self?.end(nil) }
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
