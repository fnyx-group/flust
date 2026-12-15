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
    let picker = UIDocumentPickerViewController(forExporting: [copy], asCopy: true)
    dialog = DocumentDialog(picker) { [weak self] urls in
      self?.dialog = nil
      guard let destination = urls?.first else {
        SaveCopy.remove(copy)
        promise.resolve(["saved": false, "name": NSNull()])
        return
      }
      DispatchQueue.global(qos: .userInitiated).async {
        defer { SaveCopy.remove(copy) }
        do {
          try VerifiedCopy.check(destination, holds: file)
          promise.resolve(["saved": true, "name": destination.lastPathComponent])
        } catch {
          promise.reject("left-unchecked", "The saved file could not be checked, and may be there")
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
    let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.item], asCopy: false)
    picker.allowsMultipleSelection = false
    dialog = DocumentDialog(picker) { [weak self] urls in
      self?.dialog = nil
      guard let chosen = urls?.first else {
        promise.resolve(NSNull())
        return
      }
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          promise.resolve(try BoundedRead.read(chosen, limit: Self.maxBackupBytes))
        } catch BoundedRead.Failure.tooLarge {
          promise.reject("too-large", "The file is larger than any backup")
        } catch {
          promise.reject("unreadable", "The file could not be read")
        }
      }
    }
    show(picker) { [weak self] in
      self?.dialog = nil
      promise.reject("ERR_NO_SCREEN", "The dialog could not be shown")
    }
  }

  // A sheet of the app may still be closing when the dialog is asked for, such as the export's last
  // confirmation: UIKit then refuses to present, without a word. The screen waits for its sheet to
  // be gone first, and here a refused presentation is tried again for a few seconds, then ends the
  // call rather than leave it waiting for a dialog that never shows.
  private static let showAttempts = 30
  private static let showRetryDelay = 0.1

  private func show(_ picker: UIViewController, attempt: Int = 1, refused: @escaping () -> Void) {
    guard let presenter = appContext?.utilities?.currentViewController() else {
      refused()
      return
    }
    let leaving = presenter.isBeingDismissed || presenter.presentedViewController != nil
    if !leaving {
      presenter.present(picker, animated: true)
      if picker.presentingViewController != nil { return }
    }
    guard attempt < Self.showAttempts else {
      refused()
      return
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.showRetryDelay) { [weak self] in
      // A presentation UIKit put off rather than refused shows by now: presenting the same dialog
      // twice would crash.
      if picker.presentingViewController != nil || picker.isBeingPresented { return }
      guard let self else { return refused() }
      self.show(picker, attempt: attempt + 1, refused: refused)
    }
  }

  // A second dialog while one shows is refused.
  private func notBusy(_ promise: Promise) -> Bool {
    guard dialog == nil else {
      promise.reject("ERR_BUSY", "A dialog is already showing")
      return false
    }
    return true
  }

}
