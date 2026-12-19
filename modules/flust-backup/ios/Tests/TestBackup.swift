import CryptoKit
import Foundation
import XCTest

@testable import FlustBackup

// The key, the salt and the content of the vectors in test/fixtures/backup-format.tsv, as Android's
// TestBackup.kt gives them.
let vectorKey = (0..<Argon2id.keyBytes).map { UInt8(truncatingIfNeeded: $0 * 7 + 3) }
let vectorSalt = (0..<BackupFormat.saltBytes).map { UInt8(truncatingIfNeeded: 0xb0 + $0) }
let vectorHeader = BackupFormat.header(version: 1, salt: vectorSalt)
let plainBytes = BackupFormat.plainBytes
let chunkBytes = BackupFormat.chunkBytes
let headerBytes = BackupFormat.headerBytes
let overheadBytes = BackupFormat.overheadBytes

func content(_ length: Int) -> Data {
  Data((0..<length).map { UInt8(truncatingIfNeeded: $0 * 31 + ($0 >> 8)) })
}

func hex<Bytes: Sequence>(_ bytes: Bytes) -> String where Bytes.Element == UInt8 {
  bytes.map { String(format: "%02x", $0) }.joined()
}

func unhex(_ text: String) -> [UInt8] {
  let digits = Array(text.utf8)
  return stride(from: 0, to: digits.count, by: 2).map { start in
    UInt8(String(decoding: digits[start..<(start + 2)], as: UTF8.self), radix: 16) ?? 0
  }
}

func flipped(_ file: Data, at position: Int) -> Data {
  var changed = file
  changed[changed.startIndex + position] ^= 1
  return changed
}

func cut(_ file: Data, to length: Int) -> Data {
  Data(file.prefix(length))
}

// The rows of test/fixtures/backup-format.tsv of one kind. The tests run on a simulator, which sees
// the files of the Mac, so the fixture is read where the repository is rather than copied into the
// test bundle.
func vectors(_ kind: String) throws -> [[String]] {
  // From modules/flust-backup/ios/Tests, where this file is.
  let fixture = URL(
    fileURLWithPath: "../../../../test/fixtures/backup-format.tsv",
    relativeTo: URL(fileURLWithPath: #filePath)
  ).standardizedFileURL
  let data = try XCTUnwrap(
    FileManager.default.contents(atPath: fixture.path), "Cannot read \(fixture.path)")
  let text = String(decoding: data, as: UTF8.self)
  let rows = text.split(separator: "\n")
    .filter { !$0.isEmpty && !$0.hasPrefix("#") }
    .map { $0.split(separator: "\t").map(String.init) }
    .filter { $0.first == kind }
  XCTAssertFalse(rows.isEmpty, "No \(kind) vector in \(fixture.path)")
  return rows
}

// The nonces of the vectors: a counter in big endian over 12 bytes.
final class CountingRandom: BackupRandom {
  private var next: UInt32 = 0

  func fill(_ bytes: inout [UInt8]) throws {
    let counter = withUnsafeBytes(of: next.bigEndian) { Array($0) }
    bytes = [UInt8](repeating: 0, count: bytes.count - counter.count) + counter
    next += 1
  }
}

// Argon2id with the reference code replaced: the key is the SHA-256 of the password and the salt,
// so another passphrase or another salt gives another key. Records the passwords and the salts it
// was given, as copies of their own, so that the buffer Argon2id clears is never shared.
final class FakeArgon2id {
  var passwords: [[UInt8]] = []
  var salts: [[UInt8]] = []

  lazy var argon2id = Argon2id { password, salt, _, _, _, key in
    self.passwords.append(password.map { $0 })
    self.salts.append(salt.map { $0 })
    var digest = SHA256()
    digest.update(data: password)
    digest.update(data: salt)
    key = Array(digest.finalize())
    return true
  }
}

// The reference Argon2id of the app, which records the passwords it was given and the keys it
// derived.
final class RecordingArgon2id {
  var passwords: [[UInt8]] = []
  var keys: [[UInt8]] = []

  lazy var argon2id = Argon2id { password, salt, memoryKib, passes, lanes, key in
    self.passwords.append(password.map { $0 })
    let derived = Argon2idNative.derive(
      password: password, salt: salt, memoryKib: memoryKib, passes: passes, lanes: lanes,
      key: &key)
    self.keys.append(key.map { $0 })
    return derived
  }
}

// The error is of the type given, as Kotlin's assertThrows checks it.
func assertThrows<E: Error, T>(
  _ type: E.Type, _ work: @autoclosure () throws -> T, file: StaticString = #filePath,
  line: UInt = #line
) {
  XCTAssertThrowsError(try work(), file: file, line: line) { error in
    XCTAssertTrue(error is E, "Threw \(error), not \(E.self)", file: file, line: line)
  }
}
