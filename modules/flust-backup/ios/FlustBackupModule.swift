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
    guard let presenter = presenter(promise) else { return }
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
          promise.reject("ERR_SAVE", "The saved file could not be read back as written")
        }
      }
    }
    presenter.present(picker, animated: true)
  }

  private func pickBackup(promise: Promise) {
    guard let presenter = presenter(promise) else { return }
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
    presenter.present(picker, animated: true)
  }

  // A second dialog while one shows is refused, like a missing screen to show it on.
  private func presenter(_ promise: Promise) -> UIViewController? {
    guard dialog == nil else {
      promise.reject("ERR_BUSY", "A dialog is already showing")
      return nil
    }
    guard let presenter = appContext?.utilities?.currentViewController() else {
      promise.reject("ERR_NO_SCREEN", "No screen to show the dialog on")
      return nil
    }
    return presenter
  }
}
