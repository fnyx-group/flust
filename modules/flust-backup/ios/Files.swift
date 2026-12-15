import Foundation

// The temporary copy the export dialog copies from. On a phone with a passcode, it is readable only
// while the phone is unlocked. It lives in its own folder of the app's temporary directory, so that a launch can
// remove whatever a save cut short left (docs/decisions/0055-readable-export.md).
enum SaveCopy {
  private static var folder: URL {
    FileManager.default.temporaryDirectory.appendingPathComponent("flust-save", isDirectory: true)
  }

  static func write(_ file: Data, named name: String) throws -> URL {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    // The name is flust's own; only its last part is kept, so it never leaves the folder.
    let copy = folder.appendingPathComponent((name as NSString).lastPathComponent)
    // A write cut short, such as on a full phone, leaves part of the export: it is removed at once,
    // with the folder, which holds only this copy since one dialog shows at a time.
    do {
      try file.write(to: copy, options: [.completeFileProtection])
    } catch {
      removeAll()
      throw error
    }
    return copy
  }

  static func remove(_ copy: URL) {
    try? FileManager.default.removeItem(at: copy)
  }

  static func removeAll() {
    try? FileManager.default.removeItem(at: folder)
  }
}

// Reads back the file the dialog saved and compares it, so a copy the provider cut or changed is
// known at once. A file that reads back different is deleted, since it would not open, as on
// Android.
enum VerifiedCopy {
  struct Differs: Error {}

  // The saved file could not be read back, or read back different and could not be deleted: it may
  // still be where the person saved it, unchecked. The access the export dialog grants to the file
  // it saved is not known to hold on every provider, so a file that cannot be read is left there and
  // said to be, rather than deleted though it may be right.
  struct LeftUnchecked: Error {}

  static func check(_ destination: URL, holds file: Data) throws {
    var back: Data
    do {
      // Longer than what was written is as different as any other change.
      back = try BoundedRead.read(destination, limit: file.count, clearing: true)
    } catch BoundedRead.Failure.tooLarge {
      try deleteDiffering(destination)
      throw Differs()
    } catch {
      throw LeftUnchecked()
    }
    // The export is in clear: the copy read back is this function's own, and cleared once compared.
    defer { back.resetBytes(in: back.indices) }
    if back != file {
      try deleteDiffering(destination)
      throw Differs()
    }
  }

  private static func deleteDiffering(_ destination: URL) throws {
    do {
      try coordinatedDelete(destination)
    } catch {
      throw LeftUnchecked()
    }
  }

  private static func coordinatedDelete(_ destination: URL) throws {
    let accessing = destination.startAccessingSecurityScopedResource()
    defer { if accessing { destination.stopAccessingSecurityScopedResource() } }
    var failure: Error?
    var coordination: NSError?
    NSFileCoordinator().coordinate(
      writingItemAt: destination, options: .forDeleting, error: &coordination
    ) { url in
      do { try FileManager.default.removeItem(at: url) } catch { failure = error }
    }
    if let error = coordination ?? failure { throw error }
  }
}

// Reads a whole file the person chose, up to `limit` bytes, through the access the dialog grants to
// that file only, given back once read. A longer file is refused before it fills the memory.
// `clearing` is for a file in clear: the buffer is made at its full size at once, so that it never
// moves and leaves a copy behind, and each chunk is cleared once copied.
enum BoundedRead {
  enum Failure: Error { case tooLarge }

  static func read(_ chosen: URL, limit: Int, clearing: Bool = false) throws -> Data {
    try coordinated(chosen) { url in
      let handle = try FileHandle(forReadingFrom: url)
      defer { try? handle.close() }
      var data = clearing ? Data(capacity: limit) : Data()
      do {
        while var chunk = try handle.read(upToCount: 64 * 1024), !chunk.isEmpty {
          defer { if clearing { chunk.resetBytes(in: chunk.indices) } }
          if data.count + chunk.count > limit { throw Failure.tooLarge }
          data.append(chunk)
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
// provider such as iCloud Drive has the file in place before it is read.
private func coordinated<T>(_ url: URL, _ read: (URL) throws -> T) throws -> T {
  let accessing = url.startAccessingSecurityScopedResource()
  defer { if accessing { url.stopAccessingSecurityScopedResource() } }
  var result: Result<T, Error>?
  var coordination: NSError?
  NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordination) { url in
    result = Result { try read(url) }
  }
  if let error = coordination { throw error }
  guard let result else { throw CocoaError(.fileReadUnknown) }
  return try result.get()
}
