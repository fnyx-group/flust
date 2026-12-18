import Foundation

// Android's Argon2id.kt on iOS. Imports nothing of Expo or UIKit, like BackupFormat.swift.

// The reference code did not derive the key.
struct Argon2idError: Error {
  let message = "Argon2id failed"
}

// The cost of one derivation, which the format version of a backup fixes.
struct Argon2Parameters: Equatable {
  let memoryKib: Int
  let passes: Int
  let lanes: Int
}

// Derives the key of a backup from its passphrase with Argon2id version 1.3. The derivation itself
// is the reference code's (Argon2idNative); this type holds the rules, so that the check of
// scripts/backup-ios-check.sh can replace it (docs/decisions/0054-encrypted-backup.md,
// docs/decisions/0062-ios-argon2id.md).
struct Argon2id {
  // Fills the key and returns true, or returns false. Argon2idNative.derive in the app.
  typealias Native = (
    _ password: [UInt8], _ salt: [UInt8], _ memoryKib: Int, _ passes: Int, _ lanes: Int,
    _ key: inout [UInt8]
  ) -> Bool

  static let saltBytes = 16
  static let keyBytes = 32

  // The second recommended option of RFC 9106: 64 MiB, 3 passes, 4 lanes.
  static let backupV1 = Argon2Parameters(memoryKib: 64 * 1024, passes: 3, lanes: 4)

  private let native: Native

  init(native: @escaping Native) {
    self.native = native
  }

  // Clears the password once used, whether the derivation succeeds or not: the caller hands it
  // over and must not keep another copy.
  func derive(password: inout [UInt8], salt: [UInt8], parameters: Argon2Parameters) throws
    -> [UInt8]
  {
    defer { wipe(&password) }
    guard salt.count == Self.saltBytes else {
      throw InvalidBackupArgumentError(message: "The salt is not 16 bytes long")
    }
    var key = [UInt8](repeating: 0, count: Self.keyBytes)
    let derived = native(
      password, salt, parameters.memoryKib, parameters.passes, parameters.lanes, &key)
    if !derived {
      wipe(&key)
      throw Argon2idError()
    }
    return key
  }
}

// Clears the bytes in place, through memset_s, which the compiler may not drop as a dead store.
// The buffer must be the caller's only copy: one still shared is copied first, and the copy is
// cleared instead.
func wipe(_ bytes: inout [UInt8]) {
  bytes.withUnsafeMutableBytes { buffer in
    guard let base = buffer.baseAddress else { return }
    _ = memset_s(base, buffer.count, 0, buffer.count)
  }
}
