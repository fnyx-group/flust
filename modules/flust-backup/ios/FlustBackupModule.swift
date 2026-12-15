import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

// The system's dialogs of the backup and the readable export on iOS: "save as" and "open"
// (docs/decisions/0055-readable-export.md). Sealing and opening a backup come with an Argon2id for
// iOS (docs/decisions/0054-encrypted-backup.md).
public class FlustBackupModule: Module {
  // Far above a backup without videos, as on Android.
  private static let maxBackupBytes = 16 * 1024 * 1024

  // The dialog showing, kept here since the picker holds its delegate weakly. One at a time.
  private var dialog: DocumentDialog?

  public func definition() -> ModuleDefinition {
    Name("FlustBackup")

    // A save cut short by the end of the process leaves its temporary copy behind.
    OnCreate {
      SaveCopy.removeAll()
    }

    // Writes the file to a temporary copy, which the system's export dialog copies where the person
    // chooses, then reads that file back and compares. saved is false when the person closes the
    // dialog. The temporary copy is deleted however it ends. The kind is checked as on Android; the
    // name gives the type of the file.
    AsyncFunction("saveAs") { (name: String, file: Data, kind: String, promise: Promise) in
      self.saveAs(name: name, file: file, kind: kind, promise: promise)
    }.runOnQueue(.main)

    // Asks for a backup with the system's dialog and reads it whole, in place: no copy is made.
    // Null when the person closes the dialog. A file larger than any backup is refused with
    // "too-large".
    AsyncFunction("pickBackup") { (promise: Promise) in
      self.pickBackup(promise: promise)
    }.runOnQueue(.main)
  }

  private func saveAs(name: String, file: Data, kind: String, promise: Promise) {
    guard kind == "backup" || kind == "export" else {
      promise.reject("ERR_KIND", "Unknown kind of file \(kind)")
      return
    }
    guard notBusy(promise) else { return }
    let copy: URL
    do {
      copy = try SaveCopy.write(file, named: name)
    } catch {
      promise.reject("ERR_SAVE", "The temporary copy could not be written")
      return
    }
    let picker = DocumentPicker(forExporting: [copy], asCopy: true)
    dialog = DocumentDialog(picker) { [weak self] urls in
      guard let destination = urls?.first else {
        SaveCopy.remove(copy)
        self?.dialog = nil
        promise.resolve(["saved": false, "name": NSNull()])
        return
      }
      DispatchQueue.global(qos: .userInitiated).async {
        let checked = Result { try VerifiedCopy.check(destination, holds: file) }
        SaveCopy.remove(copy)
        Self.ended(self) {
          switch checked {
          case .success:
            promise.resolve(["saved": true, "name": destination.lastPathComponent])
          case .failure:
            promise.reject(
              "left-unchecked", "The saved file could not be checked, and may be there")
          }
        }
      }
    }
    show(picker) { [weak self] in
      self?.dialog = nil
      SaveCopy.remove(copy)
      promise.reject("ERR_NO_SCREEN", "The dialog could not be shown")
    }
  }

  private func pickBackup(promise: Promise) {
    guard notBusy(promise) else { return }
    // Backups have no type of their own, so every file shows, as on Android.
    let picker = DocumentPicker(forOpeningContentTypes: [.item], asCopy: false)
    picker.allowsMultipleSelection = false
    dialog = DocumentDialog(picker) { [weak self] urls in
      guard let chosen = urls?.first else {
        self?.dialog = nil
        promise.resolve(NSNull())
        return
      }
      DispatchQueue.global(qos: .userInitiated).async {
        // Time for a provider such as iCloud Drive to download the file first.
        let read = Result {
          try BoundedRead.read(chosen, limit: Self.maxBackupBytes, waitingAtMost: 120)
        }
        Self.ended(self) {
          switch read {
          case .success(let data):
            promise.resolve(data)
          case .failure(let error as BoundedRead.Failure) where error == .tooLarge:
            promise.reject("too-large", "The file is larger than any backup")
          case .failure:
            promise.reject("unreadable", "The file could not be read")
          }
        }
      }
    }
    show(picker) { [weak self] in
      self?.dialog = nil
      promise.reject("ERR_NO_SCREEN", "The dialog could not be shown")
    }
  }

  // The call is done only once the file is read: until then another dialog is refused, so that two
  // saves never share the temporary folder. It settles even if the module is gone meanwhile.
  private static func ended(_ module: FlustBackupModule?, _ settle: @escaping () -> Void) {
    DispatchQueue.main.async { [weak module] in
      module?.dialog = nil
      settle()
    }
  }

  // A sheet of the app may still be closing when the dialog is asked for, such as the export's last
  // confirmation: UIKit then refuses to present, without a word. The screen waits for its sheet to
  // be gone first, and here a refused presentation is tried again for a few seconds, then ends the
  // call rather than leave it waiting for a dialog that never shows.
  private static let showAttempts = 30
  private static let showRetryDelay = 0.1

  private func show(_ picker: DocumentPicker, attempt: Int = 1, refused: @escaping () -> Void) {
    // No screen to show it on yet, such as just after Face ID, is tried again like a refusal.
    if let presenter = appContext?.utilities?.currentViewController(),
      !presenter.isBeingDismissed && presenter.presentedViewController == nil
    {
      presenter.present(picker, animated: true) { picker.shown = true }
    }
    // Checked after a pause every time, the last included: UIKit may put a presentation off rather
    // than refuse it, and presenting the same dialog twice would crash.
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.showRetryDelay) { [weak self] in
      if picker.shown || picker.presentingViewController != nil || picker.isBeingPresented { return }
      guard let self, attempt < Self.showAttempts else {
        // Should UIKit still show it later, it closes at once: the call has ended.
        picker.abandoned = true
        return refused()
      }
      self.show(picker, attempt: attempt + 1, refused: refused)
    }
  }

  // A second dialog while one shows, or while the file it chose is read, is refused.
  private func notBusy(_ promise: Promise) -> Bool {
    guard dialog == nil else {
      promise.reject("ERR_BUSY", "A dialog is already showing")
      return false
    }
    return true
  }
}
