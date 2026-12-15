import Foundation

// An empty file that says an erase of everything has begun and is not finished, as on Android.
// Writing and removing it both wait for the storage itself, so that a power loss neither forgets an
// erase nor brings a finished one back. On Apple's systems fsync leaves the data in the drive's
// cache: only F_FULLFSYNC asks the drive to write it.
struct EraseMarker {
  static let name = "erase-marker"

  let directory: URL

  // Application Support stays across launches and updates, and goes into the phone's backups with
  // the database. A restore replaces the whole container, so a backup taken while an erase was cut
  // short brings the marker back with the data it concerns, and the next launch finishes the erase.
  // Only a write creates the folder: a check or a removal that tried to, on a full phone, would fail
  // at every launch with no erase to finish.
  static func inApplicationSupport(creating: Bool) throws -> EraseMarker {
    let directory = try FileManager.default.url(
      for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: creating)
    return EraseMarker(directory: directory)
  }

  private var file: URL {
    directory.appendingPathComponent(Self.name)
  }

  func write() throws {
    let descriptor = open(file.path, O_WRONLY | O_CREAT, 0o600)
    guard descriptor >= 0 else { throw Self.failure("open") }
    defer { close(descriptor) }
    try Self.sync(descriptor)
    try Self.syncFolder(directory)
    // The write may have created the folder itself: its entry in Library must reach the storage too.
    try Self.syncFolder(directory.deletingLastPathComponent())
  }

  // Throws when the folder cannot be read. Taking that for no marker would open data that should be
  // gone, and taking it for a marker would erase data that should stay. Only the names are read,
  // which the data protection of the files does not hide. A folder that is not there holds no
  // marker: that is known, not guessed.
  func exists() throws -> Bool {
    do {
      return try FileManager.default.contentsOfDirectory(atPath: directory.path).contains(Self.name)
    } catch {
      // Asked of the file system itself, whatever error Foundation gave for the listing.
      var info = stat()
      if lstat(directory.path, &info) != 0 && errno == ENOENT { return false }
      throw error
    }
  }

  // Removing a marker that is already gone succeeds.
  func remove() throws {
    if unlink(file.path) != 0 && errno != ENOENT { throw Self.failure("unlink") }
    try Self.syncFolder(directory)
  }

  // Forces a folder's list of files to the storage. A file system that cannot sync a folder answers
  // EINVAL or ENOTSUP: failing then would never let an erase end, as on Android.
  private static func syncFolder(_ folder: URL) throws {
    let descriptor = open(folder.path, O_RDONLY)
    // Without the folder there is nothing to sync, which only a removal can meet.
    if descriptor < 0 && errno == ENOENT { return }
    guard descriptor >= 0 else { throw failure("open") }
    defer { close(descriptor) }
    if fcntl(descriptor, F_FULLFSYNC) == -1 && fsync(descriptor) == -1 && errno != EINVAL
      && errno != ENOTSUP
    {
      throw failure("fsync")
    }
  }

  // A file system without F_FULLFSYNC falls back to fsync.
  private static func sync(_ descriptor: Int32) throws {
    if fcntl(descriptor, F_FULLFSYNC) == -1 && fsync(descriptor) == -1 {
      throw failure("fsync")
    }
  }

  private static func failure(_ call: String) -> NSError {
    NSError(
      domain: NSPOSIXErrorDomain, code: Int(errno),
      userInfo: [NSLocalizedDescriptionKey: "\(call) failed on the erase marker"])
  }
}
