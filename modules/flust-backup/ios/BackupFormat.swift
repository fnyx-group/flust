import Foundation

// The same format and the same refusals as Android's BackupFormat.kt, which this file follows line
// by line. It imports nothing of Expo or UIKit, so that scripts/backup-ios-check.sh can build it
// alone on a Mac and check it against test/fixtures/backup-format.tsv.

// The file is signed as a backup, with a version above those flust knows: a newer flust made it,
// unless the byte of the version was damaged. Refused before any derivation, so a file cannot make
// flust spend more memory than its own versions ask for.
struct UnknownVersionError: Error {
  let version: Int
  var message: String { "Unknown backup format version \(version)" }
}

// The file does not start with the signature of a backup, or its length does not fit the format:
// it is not a backup, or it was cut short.
struct NotABackupError: Error {
  let message = "Not a flust backup"
}

// A chunk failed its check. With the first chunk, a wrong passphrase and a damaged file look the
// same.
struct WrongPassphraseOrDamagedError: Error {
  let message = "Wrong passphrase, or damaged backup"
}

// A call that breaks a rule of the format, such as an empty passphrase: a fault of the caller, as
// Kotlin's require throws.
struct InvalidBackupArgumentError: Error {
  let message: String
}

// A backup file is a header in clear, made of the signature, the format version on one byte and
// the salt of the key, then the content in chunks. Each chunk is its nonce, up to 64 KiB of
// encrypted content, then its tag. Only the last one may be shorter
// (docs/decisions/0054-encrypted-backup.md).
enum BackupFormat {
  // New backups are written with it. A version sets the Argon2id parameters, so changing them
  // needs a new version, and older ones stay readable.
  static let currentVersion = 1

  // The first bytes of every backup, "flustbak" in ASCII, so that a file of another kind is never
  // taken for a backup of a newer flust.
  private static let signature: [UInt8] = Array("flustbak".utf8)

  static let signatureBytes = 8
  static let versionOffset = signatureBytes
  static let saltOffset = versionOffset + 1
  static let saltBytes = Argon2id.saltBytes
  static let headerBytes = saltOffset + saltBytes
  static let nonceBytes = 12
  static let tagBytes = 16

  // The most content one chunk holds.
  static let plainBytes = 64 * 1024

  // What a chunk adds to the content it holds.
  static let overheadBytes = nonceBytes + tagBytes

  static let chunkBytes = plainBytes + overheadBytes

  // Far above any backup, as on Android.
  static let maxPlainBytes = 1 << 30

  // The derivation of each version, and nothing for a version flust does not know.
  static func parameters(_ version: Int) -> Argon2Parameters? {
    switch version {
    case 1: return Argon2id.backupV1
    default: return nil
    }
  }

  // What a chunk authenticates besides its content: the whole header, the chunk's number in big
  // endian, and whether it is the last one. A chunk that is moved, taken from another backup or
  // passed off as the end is refused, and so is a header that was changed.
  static func associatedData(_ header: Data, number: UInt64, last: Bool) -> Data {
    precondition(header.count == headerBytes, "The header is not \(headerBytes) bytes long")
    var data = Data(capacity: headerBytes + MemoryLayout<UInt64>.size + 1)
    data.append(header)
    withUnsafeBytes(of: number.bigEndian) { data.append(contentsOf: $0) }
    data.append(last ? 1 : 0)
    return data
  }

  // The header of a new backup.
  static func header(version: Int, salt: [UInt8]) -> Data {
    precondition(salt.count == saltBytes, "The salt is not \(saltBytes) bytes long")
    var header = Data(capacity: headerBytes)
    header.append(contentsOf: signature)
    header.append(UInt8(truncatingIfNeeded: version))
    header.append(contentsOf: salt)
    return header
  }

  // Whether the file starts with the signature of a backup.
  static func isSigned(_ file: Data) -> Bool {
    file.count >= signatureBytes && file.prefix(signatureBytes).elementsEqual(signature)
  }

  // The number of chunks of a content of this length.
  static func chunkCount(_ plainLength: Int) -> Int {
    (plainLength + plainBytes - 1) / plainBytes
  }

  // The length of the content of a file this long, or nil when no backup is this long: every chunk
  // but the last is full, the last holds at least one byte, and the content is at most
  // maxPlainBytes, so that a huge file is refused before anything is allocated.
  static func plainLength(_ fileLength: Int) -> Int? {
    let body = fileLength - headerBytes
    if body <= overheadBytes { return nil }
    let rest = body % chunkBytes
    if (1...overheadBytes).contains(rest) { return nil }
    let count = body / chunkBytes + (rest > 0 ? 1 : 0)
    let plain = body - count * overheadBytes
    return plain > maxPlainBytes ? nil : plain
  }
}

// The bytes of `data` from `offset`, counted from its start: a Data slice keeps the indices of the
// buffer it comes from.
extension Data {
  func piece(from offset: Int, count: Int) -> Data {
    let start = startIndex + offset
    return self[start..<(start + count)]
  }
}
