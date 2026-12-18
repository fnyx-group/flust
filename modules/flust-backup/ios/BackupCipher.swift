import CryptoKit
import Foundation
import Security

// Android's BackupCipher.kt on iOS, which this file follows function by function, with AES-256-GCM
// from CryptoKit. Imports nothing of Expo or UIKit, like BackupFormat.swift.

// The system's random bytes, for the salt and the nonces. A check gives a counter instead.
protocol BackupRandom {
  func fill(_ bytes: inout [UInt8]) throws
}

struct SystemRandom: BackupRandom {
  struct Failed: Error {}

  func fill(_ bytes: inout [UInt8]) throws {
    let count = bytes.count
    let status = bytes.withUnsafeMutableBytes { buffer -> OSStatus in
      guard let base = buffer.baseAddress else { return errSecSuccess }
      return SecRandomCopyBytes(kSecRandomDefault, count, base)
    }
    if status != errSecSuccess { throw Failed() }
  }
}

// Seals and opens a whole backup in memory: a backup holds a few hundred KiB at most, so it is
// never streamed. The key comes from the passphrase with Argon2id and never leaves this type. It
// keeps no state of its own between calls, so one BackupCipher may serve calls on several threads.
struct BackupCipher {
  private let argon2id: Argon2id
  private let random: BackupRandom

  init(argon2id: Argon2id, random: BackupRandom = SystemRandom()) {
    self.argon2id = argon2id
    self.random = random
  }

  // The backup file of the content, with the current version, a new salt and new nonces.
  func seal(passphrase: String, plain: Data) throws -> Data {
    guard (1...BackupFormat.maxPlainBytes).contains(plain.count) else {
      throw InvalidBackupArgumentError(message: "A backup holds 1 byte to 1 GiB")
    }
    var salt = [UInt8](repeating: 0, count: BackupFormat.saltBytes)
    try random.fill(&salt)
    let header = BackupFormat.header(version: BackupFormat.currentVersion, salt: salt)
    var key = try derive(passphrase, version: BackupFormat.currentVersion, salt: salt)
    defer { wipe(&key) }
    return try sealWithKey(header: header, key: key, plain: plain)
  }

  // The content of the backup, once every chunk has passed its check, to the last one. Throws
  // NotABackupError without the signature or with a version below currentVersion that flust does
  // not know, then UnknownVersionError above it, NotABackupError for a length no backup has, or
  // WrongPassphraseOrDamagedError, in that order of checks: all but the last cost no derivation.
  func open(passphrase: String, file: Data) throws -> Data {
    if file.count <= BackupFormat.versionOffset || !BackupFormat.isSigned(file) {
      throw NotABackupError()
    }
    let version = Int(file[file.startIndex + BackupFormat.versionOffset])
    if BackupFormat.parameters(version) == nil {
      if version > BackupFormat.currentVersion { throw UnknownVersionError(version: version) }
      throw NotABackupError()
    }
    if BackupFormat.plainLength(file.count) == nil { throw NotABackupError() }
    let salt = [UInt8](file.piece(from: BackupFormat.saltOffset, count: BackupFormat.saltBytes))
    var key = try derive(passphrase, version: version, salt: salt)
    defer { wipe(&key) }
    return try openWithKey(file: file, key: key)
  }

  // The passphrase in NFC, so that the same words typed on another keyboard give the same key,
  // then in UTF-8. Argon2id clears these bytes; the Strings themselves cannot be cleared.
  private func derive(_ passphrase: String, version: Int, salt: [UInt8]) throws -> [UInt8] {
    guard !passphrase.isEmpty else {
      throw InvalidBackupArgumentError(message: "The passphrase is empty")
    }
    let normalized = passphrase.precomposedStringWithCanonicalMapping
    guard let parameters = BackupFormat.parameters(version) else {
      throw InvalidBackupArgumentError(message: "Unknown backup format version \(version)")
    }
    var password = [UInt8](normalized.utf8)
    return try argon2id.derive(password: &password, salt: salt, parameters: parameters)
  }

  func sealWithKey(header: Data, key: [UInt8], plain: Data) throws -> Data {
    let count = BackupFormat.chunkCount(plain.count)
    let size = BackupFormat.headerBytes + plain.count + count * BackupFormat.overheadBytes
    var file = Data(capacity: size)
    file.append(header)
    // CryptoKit keeps its own copy of the key, which cannot be cleared.
    let keySpec = SymmetricKey(data: key)
    for number in 0..<count {
      let start = number * BackupFormat.plainBytes
      let length = min(BackupFormat.plainBytes, plain.count - start)
      var nonce = [UInt8](repeating: 0, count: BackupFormat.nonceBytes)
      try random.fill(&nonce)
      let sealed = try AES.GCM.seal(
        plain.piece(from: start, count: length), using: keySpec,
        nonce: try AES.GCM.Nonce(data: nonce),
        authenticating: BackupFormat.associatedData(
          header, number: UInt64(number), last: number == count - 1))
      file.append(contentsOf: nonce)
      file.append(sealed.ciphertext)
      file.append(sealed.tag)
    }
    precondition(file.count == size, "The backup is not \(size) bytes long")
    return file
  }

  func openWithKey(file: Data, key: [UInt8]) throws -> Data {
    guard let length = BackupFormat.plainLength(file.count) else { throw NotABackupError() }
    var plain = Data(count: length)
    let header = file.piece(from: 0, count: BackupFormat.headerBytes)
    let count = BackupFormat.chunkCount(plain.count)
    let keySpec = SymmetricKey(data: key)
    var position = BackupFormat.headerBytes
    do {
      for number in 0..<count {
        let length = min(BackupFormat.chunkBytes, file.count - position)
        let box = try AES.GCM.SealedBox(
          nonce: AES.GCM.Nonce(data: file.piece(from: position, count: BackupFormat.nonceBytes)),
          ciphertext: file.piece(
            from: position + BackupFormat.nonceBytes, count: length - BackupFormat.overheadBytes),
          tag: file.piece(
            from: position + length - BackupFormat.tagBytes, count: BackupFormat.tagBytes))
        var chunk = try AES.GCM.open(
          box, using: keySpec,
          authenticating: BackupFormat.associatedData(
            header, number: UInt64(number), last: number == count - 1))
        // The content of this chunk is copied into place, then its own buffer is cleared.
        let start = number * BackupFormat.plainBytes
        plain.replaceSubrange(start..<(start + chunk.count), with: chunk)
        chunk.resetBytes(in: chunk.startIndex..<chunk.endIndex)
        position += length
      }
      return plain
    } catch CryptoKitError.authenticationFailure {
      // The tag does not match. Any other failure of the cipher says nothing about the file, and
      // is thrown as it is.
      plain.resetBytes(in: 0..<plain.count)
      throw WrongPassphraseOrDamagedError()
    } catch {
      plain.resetBytes(in: 0..<plain.count)
      throw error
    }
  }
}
