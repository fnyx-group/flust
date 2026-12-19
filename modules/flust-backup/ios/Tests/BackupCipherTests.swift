import XCTest

@testable import FlustBackup

// Android's BackupCipherTest.kt, test by test.
final class BackupCipherTests: XCTestCase {
  private let fake = FakeArgon2id()
  private lazy var cipher = BackupCipher(argon2id: fake.argon2id)
  private let passphrase = "le chat dort sur le radiateur"

  private func sealed(_ length: Int) throws -> Data {
    try cipher.seal(passphrase: passphrase, plain: content(length))
  }

  private func assertRefused(_ file: Data, line: UInt = #line) {
    assertThrows(
      WrongPassphraseOrDamagedError.self, try cipher.open(passphrase: passphrase, file: file),
      line: line)
  }

  private func assertNotABackupWithoutDerivation(_ file: Data, line: UInt = #line) {
    let before = fake.passwords.count
    assertThrows(
      NotABackupError.self, try cipher.open(passphrase: passphrase, file: file), line: line)
    XCTAssertEqual(fake.passwords.count, before, "A derivation ran", line: line)
  }

  func testOpensWhatItSealedAtEveryLengthAroundAChunk() throws {
    let lengths = [
      1, 2, plainBytes - 1, plainBytes, plainBytes + 1, 3 * plainBytes, 3 * plainBytes + 7,
    ]
    for length in lengths {
      let file = try sealed(length)
      XCTAssertEqual(file.count, headerBytes + length + BackupFormat.chunkCount(length) * 28)
      XCTAssertEqual(try cipher.open(passphrase: passphrase, file: file), content(length))
    }
  }

  func testWritesTheSignatureTheCurrentVersionAndANewSaltAndNewNoncesAtEachBackup() throws {
    let first = try sealed(100)
    let second = try sealed(100)

    XCTAssertEqual(headerBytes, 25)
    XCTAssertEqual(Data(first.prefix(8)), Data("flustbak".utf8))
    XCTAssertEqual(first[8], UInt8(BackupFormat.currentVersion))
    XCTAssertNotEqual(first.subdata(in: 9..<25), second.subdata(in: 9..<25))
    XCTAssertNotEqual(first, second)
  }

  func testRefusesAFileWithoutTheSignatureBeforeAnyDerivation() throws {
    let file = try sealed(100)
    for position in 0..<BackupFormat.signatureBytes {
      assertNotABackupWithoutDerivation(flipped(file, at: position))
    }
    // A backup of the first builds, without the signature, and text that is not a backup.
    assertNotABackupWithoutDerivation(file.subdata(in: BackupFormat.signatureBytes..<file.count))
    for text in ["flust", "flustbak", "I like big flustbak files"] {
      assertNotABackupWithoutDerivation(Data(text.utf8))
    }
  }

  func testRefusesAWrongPassphrase() throws {
    let file = try sealed(1000)

    assertThrows(
      WrongPassphraseOrDamagedError.self,
      try cipher.open(passphrase: "le chien dort sur le radiateur", file: file))
  }

  func testGivesTheSameKeyToTheSameWordsTypedWithCombiningAccents() throws {
    let decomposed = "un e\u{301}le\u{301}phant rose a\u{300} ve\u{301}lo"
    let composed = "un \u{e9}l\u{e9}phant rose \u{e0} v\u{e9}lo"
    let file = try cipher.seal(passphrase: decomposed, plain: content(50))

    XCTAssertEqual(try cipher.open(passphrase: composed, file: file), content(50))
  }

  func testRefusesAVersionItDoesNotKnowBeforeAnyDerivation() throws {
    var zero = try sealed(100)
    zero[BackupFormat.versionOffset] = 0
    // No flust wrote a version 0: a newer flust cannot have made it.
    assertNotABackupWithoutDerivation(zero)
    for version in [2, 255] {
      var file = try sealed(100)
      file[BackupFormat.versionOffset] = UInt8(version)
      let before = fake.passwords.count

      XCTAssertThrowsError(try cipher.open(passphrase: passphrase, file: file)) { error in
        XCTAssertEqual((error as? UnknownVersionError)?.version, version)
      }
      XCTAssertEqual(fake.passwords.count, before)
    }
  }

  func testRefusesAFileTooShortForABackupBeforeAnyDerivation() throws {
    let file = try sealed(plainBytes + 10)

    assertNotABackupWithoutDerivation(Data())
    assertNotABackupWithoutDerivation(cut(file, to: 1))
    assertNotABackupWithoutDerivation(cut(file, to: BackupFormat.versionOffset + 1))
    assertNotABackupWithoutDerivation(cut(file, to: headerBytes))
    assertNotABackupWithoutDerivation(cut(file, to: headerBytes + overheadBytes))
    // Cut inside the nonce or the tag of the last chunk.
    assertNotABackupWithoutDerivation(cut(file, to: headerBytes + chunkBytes + 5))
    assertNotABackupWithoutDerivation(cut(file, to: headerBytes + chunkBytes + overheadBytes))
  }

  func testKnowsNoBackupWithMoreThan1GiBOfContent() {
    let largest = headerBytes + BackupFormat.maxPlainBytes / plainBytes * chunkBytes

    XCTAssertEqual(BackupFormat.plainLength(largest), BackupFormat.maxPlainBytes)
    XCTAssertNil(BackupFormat.plainLength(largest + overheadBytes + 1))
    XCTAssertNil(BackupFormat.plainLength(Int(Int32.max)))
  }

  func testRefusesAFileCutAfterAChunk() throws {
    let file = try sealed(2 * plainBytes + 10)

    assertRefused(cut(file, to: headerBytes + chunkBytes))
    assertRefused(cut(file, to: headerBytes + 2 * chunkBytes))
  }

  func testRefusesAFileCutInsideItsLastChunk() throws {
    let file = try sealed(plainBytes + 100)

    assertRefused(cut(file, to: file.count - 1))
    assertRefused(cut(file, to: file.count - 50))
  }

  func testRefusesAFileWithAByteChangedAnywhere() throws {
    let file = try sealed(plainBytes + 100)
    let secondChunk = headerBytes + chunkBytes
    for position in [9, 24, 25, 38, 100, secondChunk - 1, secondChunk + 3, file.count - 1] {
      assertRefused(flipped(file, at: position))
    }
  }

  func testRefusesChunksThatAreSwappedRepeatedOrAdded() throws {
    let file = try sealed(3 * plainBytes)
    let header = file.subdata(in: 0..<headerBytes)
    let chunks = (0..<3).map { index in
      file.subdata(
        in: (headerBytes + index * chunkBytes)..<(headerBytes + (index + 1) * chunkBytes))
    }

    assertRefused(header + chunks[1] + chunks[0] + chunks[2])
    assertRefused(header + chunks[0] + chunks[0] + chunks[2])
    assertRefused(header + chunks[0] + chunks[1] + chunks[2] + chunks[2])
    // The last chunk without the one before it.
    assertRefused(header + chunks[0] + chunks[2])
  }

  func testRefusesAChunkTakenFromAnotherBackupUnderTheSameKey() throws {
    let otherHeader = BackupFormat.header(version: 1, salt: [UInt8](repeating: 9, count: 16))
    let ours = try cipher.sealWithKey(
      header: vectorHeader, key: vectorKey, plain: content(2 * plainBytes))
    let theirs = try cipher.sealWithKey(
      header: otherHeader, key: vectorKey, plain: content(2 * plainBytes))
    let secondChunk = headerBytes + chunkBytes
    let mixed = ours.subdata(in: 0..<secondChunk) + theirs.subdata(in: secondChunk..<theirs.count)

    assertThrows(
      WrongPassphraseOrDamagedError.self, try cipher.openWithKey(file: mixed, key: vectorKey))
    XCTAssertEqual(try cipher.openWithKey(file: ours, key: vectorKey), content(2 * plainBytes))
  }

  func testRefusesAnEmptyPassphraseAndAnEmptyBackup() throws {
    let file = try sealed(10)

    assertThrows(
      InvalidBackupArgumentError.self, try cipher.seal(passphrase: "", plain: content(10)))
    assertThrows(
      InvalidBackupArgumentError.self, try cipher.seal(passphrase: passphrase, plain: Data()))
    assertThrows(InvalidBackupArgumentError.self, try cipher.open(passphrase: "", file: file))
  }

  // A Data slice keeps the indices of its buffer: the cipher reads it from its own start.
  func testOpensAFileGivenAsASliceOfALargerBuffer() throws {
    let padded = try Data([0, 0, 0]) + sealed(500)

    XCTAssertEqual(try cipher.open(passphrase: passphrase, file: padded[3...]), content(500))
  }

  // A random source that fails stops the backup: no salt or nonce is ever left at zero.
  func testFailsWhenTheRandomSourceFails() {
    struct Failing: BackupRandom {
      struct Failed: Error {}
      func fill(_ bytes: inout [UInt8]) throws { throw Failed() }
    }
    let failing = BackupCipher(argon2id: fake.argon2id, random: Failing())

    XCTAssertThrowsError(try failing.seal(passphrase: passphrase, plain: content(10)))
    XCTAssertTrue(fake.passwords.isEmpty)
  }

  // The system's random source of iOS gives a new salt and new nonces each time.
  func testTheSystemRandomSourceFillsTheBuffer() throws {
    var first = [UInt8](repeating: 0, count: 32)
    var second = [UInt8](repeating: 0, count: 32)
    try SystemRandom().fill(&first)
    try SystemRandom().fill(&second)

    XCTAssertNotEqual(first, [UInt8](repeating: 0, count: 32))
    XCTAssertNotEqual(first, second)
  }
}
