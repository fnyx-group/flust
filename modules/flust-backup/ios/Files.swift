import Foundation

// The temporary copy the export dialog copies from. On a phone with a passcode, it is readable only
// while the phone is unlocked. Each save has a folder of its own in the app's temporary directory,
// so that a read still running never meets the next save, and a launch can remove whatever a save
// cut short left (docs/decisions/0055-readable-export.md).
enum SaveCopy {
  private static var folder: URL {
    FileManager.default.temporaryDirectory.appendingPathComponent("flust-save", isDirectory: true)
  }

  static func write(_ file: Data, named name: String) throws -> URL {
    let own = folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try FileManager.default.createDirectory(at: own, withIntermediateDirectories: true)
    // The name is flust's own; only its last part is kept, so it never leaves the folder.
    let copy = own.appendingPathComponent((name as NSString).lastPathComponent)
    // A write cut short, such as on a full phone, leaves part of the export: it is removed at once.
    do {
      try file.write(to: copy, options: [.completeFileProtection])
    } catch {
      try? FileManager.default.removeItem(at: own)
      throw error
    }
    return copy
  }

  // With the save's own folder.
  static func remove(_ copy: URL) {
    try? FileManager.default.removeItem(at: copy.deletingLastPathComponent())
  }

  static func removeAll() {
    try? FileManager.default.removeItem(at: folder)
  }
}

// Reads back the file the dialog saved and compares it, so a copy the provider cut or changed is
// known at once. On iOS the system writes that file, not flust, and flust deletes nothing outside
// its own folders: whether the destination is the new file or one it replaced or kept beside is
// not known for sure, so a file that differs is left, and said to be, like one that cannot be read.
enum VerifiedCopy {
  // The saved file could not be read back, or read back different: it may still be where the
  // person saved it, unchecked.
  struct LeftUnchecked: Error {}

  // The system has just written the file: a provider that takes longer is not answering.
  static let waitSeconds: TimeInterval = 30

  static func check(_ destination: URL, holds file: Data) throws {
    var back: Data
    do {
      // Longer than what was written is as different as any other change.
      back = try BoundedRead.read(
        destination, limit: file.count, waitingAtMost: waitSeconds, clearing: true)
    } catch {
      throw LeftUnchecked()
    }
    // The export is in clear: the copy read back is this function's own, and cleared once compared.
    defer { back.resetBytes(in: back.indices) }
    if back != file { throw LeftUnchecked() }
  }
}

// Reads a whole file the person chose, up to `limit` bytes, through the access the dialog grants to
// that file only, given back once read. A longer file is refused before it fills the memory.
// `clearing` is for a file in clear: the buffer is made at its full size at once, so that it never
// moves and leaves a copy behind, and each chunk is cleared once copied.
enum BoundedRead {
  enum Failure: Error { case tooLarge, tooSlow }

  static func read(
    _ chosen: URL, limit: Int, waitingAtMost wait: TimeInterval, clearing: Bool = false
  ) throws -> Data {
    // The wait covers the read too: a provider that stops giving bytes fails it at the next chunk.
    // A single read the system itself holds cannot be cut short; the call ends anyway, by its own
    // limit in the module.
    let deadline = ProcessInfo.processInfo.systemUptime + wait
    return try coordinated(chosen, waitingAtMost: wait) { url in
      let handle = try FileHandle(forReadingFrom: url)
      defer { try? handle.close() }
      var data = clearing ? Data(capacity: limit) : Data()
      do {
        while var chunk = try handle.read(upToCount: 64 * 1024), !chunk.isEmpty {
          defer { if clearing { chunk.resetBytes(in: chunk.indices) } }
          if data.count + chunk.count > limit { throw Failure.tooLarge }
          data.append(chunk)
          if ProcessInfo.processInfo.systemUptime > deadline { throw Failure.tooSlow }
        }
      } catch {
        if clearing { data.resetBytes(in: data.indices) }
        throw error
      }
      return data
    }
  }
}

// A read of a file outside the app: with the access the dialog granted, and coordinated, so that a
// provider such as iCloud Drive has the file in place before it is read. A provider that does not
// answer is waited for `wait` seconds at most, then the coordination is cancelled and the read
// fails, so that the screen never waits for good.
private func coordinated<T>(
  _ url: URL, waitingAtMost wait: TimeInterval, _ read: (URL) throws -> T
) throws -> T {
  let accessing = url.startAccessingSecurityScopedResource()
  defer { if accessing { url.stopAccessingSecurityScopedResource() } }
  var result: Result<T, Error>?
  var coordination: NSError?
  let coordinator = NSFileCoordinator()
  let giveUp = DispatchWorkItem { coordinator.cancel() }
  DispatchQueue.global().asyncAfter(deadline: .now() + wait, execute: giveUp)
  defer { giveUp.cancel() }
  coordinator.coordinate(readingItemAt: url, options: [], error: &coordination) { url in
    result = Result { try read(url) }
  }
  if let error = coordination { throw error }
  guard let result else { throw CocoaError(.fileReadUnknown) }
  return try result.get()
}

// Bytes in clear that the module clears once used. They are this box's own, so clearing them in
// place reaches the one buffer; should anything else still share it, Swift copies first and the
// copy is cleared instead. Cleared from one thread at a time: the read back, the main queue when
// no read back runs, or the serial queue of the call that received them.
final class ClearedBytes {
  private(set) var data: Data

  init(_ data: Data) {
    self.data = data
  }

  func clear() {
    data.resetBytes(in: data.indices)
  }

  // Once the call that received them has returned, so that its argument no longer shares them.
  // A call that runs on a serial queue passes that queue: Expo holds the arguments until the block
  // that called it ends, and the next block of the queue runs only then.
  func clearLater(on queue: DispatchQueue = .main) {
    queue.async { self.clear() }
  }
}
