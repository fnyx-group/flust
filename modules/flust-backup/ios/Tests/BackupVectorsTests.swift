import CryptoKit
import XCTest

@testable import FlustBackup

// The vectors of test/fixtures/backup-format.tsv, which fix the format on both platforms, as
// Android's BackupVectorsTest.kt reads them. Here the keys are also derived with the reference
// Argon2id that the app ships, as scripts/backup-ios-check.sh derives them on the Mac.
final class BackupVectorsTests: XCTestCase {
  func testSealsAndOpensTheSmallFilesAsTheVectors() throws {
    for row in try vectors("stored") {
      let plain = content(Int(row[1]) ?? -1)
      let file = try BackupCipher(argon2id: FakeArgon2id().argon2id, random: CountingRandom())
        .sealWithKey(header: vectorHeader, key: vectorKey, plain: plain)

      XCTAssertEqual(hex(file), row[2], "Stored vector of \(row[1]) bytes")
      XCTAssertEqual(
        try BackupCipher(argon2id: FakeArgon2id().argon2id).openWithKey(file: file, key: vectorKey),
        plain)
    }
  }

  func testSealsAndOpensEveryFileAsTheVectors() throws {
    for row in try vectors("file") {
      let plain = content(Int(row[1]) ?? -1)
      let file = try BackupCipher(argon2id: FakeArgon2id().argon2id, random: CountingRandom())
        .sealWithKey(header: vectorHeader, key: vectorKey, plain: plain)

      XCTAssertEqual(file.count, Int(row[2]), "File vector of \(row[1]) bytes")
      XCTAssertEqual(hex(SHA256.hash(data: file)), row[3], "File vector of \(row[1]) bytes")
      XCTAssertEqual(
        try BackupCipher(argon2id: FakeArgon2id().argon2id).openWithKey(file: file, key: vectorKey),
        plain)
    }
  }

  func testDerivesFromThePassphraseInNFCAndUTF8WithTheSaltOfTheFile() throws {
    let keys = try vectors("key")
    XCTAssertEqual(keys.count, 2)
    for row in keys {
      let passphrase = String(decoding: unhex(row[1]), as: UTF8.self)
      let fake = FakeArgon2id()
      let file =
        BackupFormat.header(version: 1, salt: unhex(row[2])) + Data(count: overheadBytes + 1)

      assertThrows(
        WrongPassphraseOrDamagedError.self,
        try BackupCipher(argon2id: fake.argon2id).open(passphrase: passphrase, file: file))

      let normalized = passphrase.precomposedStringWithCanonicalMapping
      XCTAssertEqual(fake.passwords, [Array(normalized.utf8)])
      XCTAssertEqual(fake.salts, [unhex(row[2])])
    }
    // The second passphrase was typed with combining accents: Argon2id is not given what was typed.
    let typed = unhex(keys[1][1])
    let nfc = Array("un \u{e9}l\u{e9}phant rose \u{e0} v\u{e9}lo".utf8)
    XCTAssertNotEqual(typed, nfc)
    XCTAssertEqual(
      Array(String(decoding: typed, as: UTF8.self).precomposedStringWithCanonicalMapping.utf8), nfc)
  }

  // Each key is derived through the cipher, from the passphrase as typed, with the reference
  // Argon2id: the file has the salt of the vector, and one chunk that cannot pass. A file sealed
  // under the key of the vector, as Android seals it, then opens from the passphrase.
  func testDerivesTheKeysOfTheVectorsWithTheReferenceArgon2id() throws {
    for row in try vectors("key") {
      let typed = String(decoding: unhex(row[1]), as: UTF8.self)
      let salt = unhex(row[2])
      let real = RecordingArgon2id()
      let opener = BackupCipher(argon2id: real.argon2id)
      let header = BackupFormat.header(version: 1, salt: salt)

      assertThrows(
        WrongPassphraseOrDamagedError.self,
        try opener.open(passphrase: typed, file: header + Data(count: overheadBytes + 1)))
      XCTAssertEqual(real.keys.map { hex($0) }, [row[3]])
      XCTAssertEqual(real.passwords, [Array(typed.precomposedStringWithCanonicalMapping.utf8)])

      let file = try opener.sealWithKey(header: header, key: unhex(row[3]), plain: content(1000))
      XCTAssertEqual(try opener.open(passphrase: typed, file: file), content(1000))
    }
  }

  // A backup sealed and opened with the reference Argon2id, as on the phone.
  func testSealsAndOpensWithTheReferenceArgon2id() throws {
    let real = RecordingArgon2id()
    let backups = BackupCipher(argon2id: real.argon2id)
    let plain = content(plainBytes + 10)
    let file = try backups.seal(passphrase: "correct horse battery staple", plain: plain)

    XCTAssertEqual(try backups.open(passphrase: "correct horse battery staple", file: file), plain)
    assertThrows(
      WrongPassphraseOrDamagedError.self,
      try backups.open(passphrase: "correct horse battery stapler", file: file))
    XCTAssertEqual(real.keys.count, 3)
    XCTAssertEqual(real.keys[0], real.keys[1])
    XCTAssertNotEqual(real.keys[0], real.keys[2])
  }
}
