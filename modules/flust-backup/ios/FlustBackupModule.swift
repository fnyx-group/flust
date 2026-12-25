import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

// Seals and opens backup files for JavaScript, which reads the data, as on Android, and shows the
// system's dialogs of the backup and the readable export: "save as" and "open"
// (docs/decisions/0054-encrypted-backup.md, docs/decisions/0055-readable-export.md). The format
// and the cipher are in BackupFormat.swift and BackupCipher.swift, which know nothing of Expo.
public class FlustBackupModule: Module {
  // Far above a backup without videos, as on Android.
  private static let maxBackupBytes = 16 * 1024 * 1024

  private let cipher = BackupCipher(argon2id: Argon2id(native: Argon2idNative.derive))

  // A derivation takes 64 MiB and a noticeable time: it runs off the main queue, on a queue of its
  // own rather than the one Expo shares between the modules, and one at a time, so that two calls
  // never ask for twice the memory.
  private static let derivationQueue = DispatchQueue(
    label: "org.fnyxgroup.flust.backup.derivation", qos: .userInitiated)

  // The call under way, which keeps its dialog's delegate, since the picker holds it weakly. One at
  // a time.
  private var current: Call?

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

    // Called when flust locks: a dialog left open would stay usable over the lock screen.
    AsyncFunction("closeDialog") { () -> Void in
      self.current?.dialog?.close()
    }.runOnQueue(.main)

    // The clear content is cleared here too once sealed: this copy is the module's own. Cleared on
    // the queue of the call, once Expo's block, which still holds the argument, has ended.
    AsyncFunction("seal") { (passphrase: String, received: Data) throws -> Data in
      let plain = ClearedBytes(received)
      defer { plain.clearLater(on: Self.derivationQueue) }
      return try Self.derived { try self.cipher.seal(passphrase: passphrase, plain: plain.data) }
    }.runOnQueue(Self.derivationQueue)

    // The code of the error tells JavaScript why a file is refused, with the codes of Android.
    AsyncFunction("open") { (passphrase: String, file: Data) throws -> Data in
      do {
        return try Self.derived { try self.cipher.open(passphrase: passphrase, file: file) }
      } catch let refused as UnknownVersionError {
        throw Exception(
          name: "UnknownVersion", description: refused.message, code: "unknown-version")
      } catch let refused as NotABackupError {
        throw Exception(name: "NotABackup", description: refused.message, code: "not-a-backup")
      } catch let refused as WrongPassphraseOrDamagedError {
        throw Exception(
          name: "WrongPassphraseOrDamaged", description: refused.message,
          code: "wrong-passphrase-or-damaged")
      }
    }.runOnQueue(Self.derivationQueue)
  }

  // The reference code refused to derive, for example for want of 64 MiB on a phone short of
  // memory. A call that breaks a rule of the format, such as an empty passphrase, keeps its
  // message.
  private static func derived<T>(_ work: () throws -> T) throws -> T {
    do {
      return try work()
    } catch let failed as Argon2idError {
      throw Exception(
        name: "DerivationFailed", description: failed.message, code: "derivation-failed")
    } catch let invalid as InvalidBackupArgumentError {
      throw Exception(name: "InvalidArgument", description: invalid.message, code: "ERR_ARGUMENT")
    }
  }

  private func saveAs(name: String, file received: Data, kind: String, promise: Promise) {
    // The export is in clear: the module's copy is cleared however the call ends, as on Android.
    let file = ClearedBytes(received)
    guard kind == "backup" || kind == "export" else {
      file.clearLater()
      promise.reject("ERR_KIND", "Unknown kind of file \(kind)")
      return
    }
    guard notBusy(promise) else {
      file.clearLater()
      return
    }
    let copy: URL
    do {
      copy = try SaveCopy.write(file.data, named: name)
    } catch {
      file.clearLater()
      promise.reject("ERR_SAVE", "The temporary copy could not be written")
      return
    }
    let call = start(promise)
    call.dialog = DocumentDialog(
      done: { [weak self] urls in
        // The system has made its copy by now, or made none: the temporary one goes at once, before
        // the read back.
        SaveCopy.remove(copy)
        guard let destination = urls?.first else {
          file.clear()
          Self.end(self, call) { $0.resolve(["saved": false, "name": NSNull()]) }
          return
        }
        // A provider that holds the read for good still lets the call end, the file unchecked.
        Self.end(self, call, after: VerifiedCopy.waitSeconds + 5) {
          $0.reject("left-unchecked", "The saved file could not be checked, and may be there")
        }
        DispatchQueue.global(qos: .userInitiated).async {
          let checked = Result { try VerifiedCopy.check(destination, holds: file.data) }
          file.clear()
          Self.end(self, call) {
            switch checked {
            case .success:
              $0.resolve(["saved": true, "name": destination.lastPathComponent])
            case .failure:
              $0.reject("left-unchecked", "The saved file could not be checked, and may be there")
            }
          }
        }
      },
      vanished: { [weak self] in
        // Whether the person saved before the dialog left is not known: the file may be there.
        SaveCopy.remove(copy)
        file.clear()
        Self.end(self, call) {
          $0.reject("left-unchecked", "The dialog left without a word, and the file may be there")
        }
      })
    show(call, make: { DocumentPicker(forExporting: [copy], asCopy: true) }) { [weak self] in
      file.clear()
      SaveCopy.remove(copy)
      Self.end(self, call) { $0.reject("ERR_NO_SCREEN", "The dialog could not be shown") }
    }
  }

  private func pickBackup(promise: Promise) {
    guard notBusy(promise) else { return }
    let call = start(promise)
    call.dialog = DocumentDialog(
      done: { [weak self] urls in
        guard let chosen = urls?.first else {
          Self.end(self, call) { $0.resolve(NSNull()) }
          return
        }
        Self.end(self, call, after: Self.openSeconds + 5) {
          $0.reject("unreadable", "The file could not be read in time")
        }
        DispatchQueue.global(qos: .userInitiated).async {
          let read = Result {
            try BoundedRead.read(chosen, limit: Self.maxBackupBytes, waitingAtMost: Self.openSeconds)
          }
          Self.end(self, call) {
            switch read {
            case .success(let data):
              $0.resolve(data)
            case .failure(let error as BoundedRead.Failure) where error == .tooLarge:
              $0.reject("too-large", "The file is larger than any backup")
            case .failure:
              $0.reject("unreadable", "The file could not be read")
            }
          }
        }
      },
      vanished: { [weak self] in
        Self.end(self, call) { $0.resolve(NSNull()) }
      })
    // Backups have no type of their own, so every file shows, as on Android.
    let make: () -> DocumentPicker = {
      let picker = DocumentPicker(forOpeningContentTypes: [.item], asCopy: false)
      picker.allowsMultipleSelection = false
      return picker
    }
    show(call, make: make) { [weak self] in
      Self.end(self, call) { $0.reject("ERR_NO_SCREEN", "The dialog could not be shown") }
    }
  }

  // Time for a provider such as iCloud Drive to download the file of a restore first.
  private static let openSeconds: TimeInterval = 120

  private func start(_ promise: Promise) -> Call {
    let call = Call(promise)
    current = call
    return call
  }

  // Ends the call once, on the main queue, now or after `delay` seconds, whichever of its endings
  // comes first: the others do nothing. Only then is another dialog allowed. A read back that runs
  // past its limit goes on alone, in a temporary folder of its own, and clears its copy of the
  // export only once it returns. It ends even if the module is gone meanwhile.
  private static func end(
    _ module: FlustBackupModule?, _ call: Call, after delay: TimeInterval = 0,
    _ settle: @escaping (Promise) -> Void
  ) {
    DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak module] in
      guard call.settle(settle) else { return }
      if module?.current === call { module?.current = nil }
    }
  }

  // A sheet of the app may still be closing when the dialog is asked for, such as the export's last
  // confirmation: UIKit then refuses to present, without a word. The screen waits for its sheet to
  // be gone first, and here a refused presentation is tried again for a few seconds, then ends the
  // call rather than leave it waiting for a dialog that never shows.
  private static let showAttempts = 30
  private static let showRetryDelay = 0.1

  private func show(
    _ call: Call, make: @escaping () -> DocumentPicker, attempt: Int = 1,
    refused: @escaping () -> Void
  ) {
    // The lock may have closed the dialog meanwhile, and the call not have ended yet.
    guard let dialog = call.dialog, dialog.takesPicker else { return }
    // A new dialog for each try, so that one UIKit put off rather than refused is never presented
    // twice, which would crash.
    let picker = make()
    dialog.attach(picker)
    // No screen to show it on yet, such as just after Face ID, is tried again like a refusal, and so
    // is a dialog given up that UIKit shows late: it closes by itself, and nothing goes over it.
    if let presenter = appContext?.utilities?.currentViewController(),
      !(presenter is DocumentPicker),
      !presenter.isBeingDismissed && presenter.presentedViewController == nil
    {
      presenter.present(picker, animated: true) { picker.shown = true }
    }
    // Checked after a pause every time, the last included.
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.showRetryDelay) { [weak self] in
      // Closed by the lock, or ended: not a refusal, and the dialog ends the call itself.
      guard dialog.takesPicker else { return }
      if picker.shown || picker.presentingViewController != nil || picker.isBeingPresented { return }
      // Given up: should UIKit still show it later, it closes at once and tells nothing.
      picker.abandon()
      guard let self, attempt < Self.showAttempts else { return refused() }
      self.show(call, make: make, attempt: attempt + 1, refused: refused)
    }
  }

  // A second dialog while one shows, or while the file it chose is read, is refused.
  private func notBusy(_ promise: Promise) -> Bool {
    guard current == nil else {
      promise.reject("ERR_BUSY", "A dialog is already showing")
      return false
    }
    return true
  }
}
