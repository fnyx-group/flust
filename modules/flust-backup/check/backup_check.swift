import CryptoKit
import Foundation

// Checks the iOS backup format, ios/BackupFormat.swift and ios/BackupCipher.swift, against the
// vectors of test/fixtures/backup-format.tsv, read on the standard input, and the refusals that
// Android's BackupCipherTest.kt and BackupVectorsTest.kt check. The keys of the vectors are
// derived through the cipher with the reference Argon2id of ios/argon2, as the app derives them.
// Never shipped. Built and run on a Mac by scripts/backup-ios-check.sh; exits with 1 when a check
// fails.

// The key, the salt and the content of the vectors.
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
    UInt8(String(decoding: digits[start..<(start + 2)], as: UTF8.self), radix: 16)!
  }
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
// so another passphrase or another salt gives another key. Records the passwords it was given, as
// copies of their own, so that the buffer Argon2id clears is never shared.
final class FakeArgon2id {
  var passwords: [[UInt8]] = []

  lazy var argon2id = Argon2id { password, salt, _, _, _, key in
    self.passwords.append(password.map { $0 })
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

var failures = 0

func check(_ name: String, _ passed: Bool) {
  print("\(name): \(passed ? "ok" : "FAILED")")
  if !passed { failures += 1 }
}

func throwsError<E: Error>(_ type: E.Type, _ work: () throws -> Any) -> Bool {
  do {
    _ = try work()
    return false
  } catch is E {
    return true
  } catch {
    return false
  }
}

let fake = FakeArgon2id()
let cipher = BackupCipher(argon2id: fake.argon2id)
let passphrase = "le chat dort sur le radiateur"

func sealed(_ length: Int) throws -> Data {
  try cipher.seal(passphrase: passphrase, plain: content(length))
}

func isRefused(_ file: Data) -> Bool {
  throwsError(WrongPassphraseOrDamagedError.self) {
    try cipher.open(passphrase: passphrase, file: file)
  }
}

func isNotABackupWithoutDerivation(_ file: Data) -> Bool {
  let before = fake.passwords.count
  let refused = throwsError(NotABackupError.self) {
    try cipher.open(passphrase: passphrase, file: file)
  }
  return refused && fake.passwords.count == before
}

func flipped(_ file: Data, at position: Int) -> Data {
  var changed = file
  changed[changed.startIndex + position] ^= 1
  return changed
}

func cut(_ file: Data, to length: Int) -> Data {
  Data(file.prefix(length))
}

func readVectors() -> [String: [[String]]] {
  var rows: [String: [[String]]] = [:]
  while let line = readLine() {
    if line.isEmpty || line.hasPrefix("#") { continue }
    let fields = line.split(separator: "\t").map(String.init)
    rows[fields[0], default: []].append(fields)
  }
  return rows
}

func checkVectors(_ rows: [String: [[String]]]) throws {
  let stored = rows["stored"] ?? []
  let files = rows["file"] ?? []
  let keys = rows["key"] ?? []
  check(
    "The fixture has its stored, file and key vectors",
    !stored.isEmpty && !files.isEmpty && keys.count == 2)

  for row in stored {
    let plain = content(Int(row[1])!)
    let file = try BackupCipher(argon2id: fake.argon2id, random: CountingRandom())
      .sealWithKey(header: vectorHeader, key: vectorKey, plain: plain)
    check("Stored vector of \(row[1]) bytes", hex(file) == row[2])
    let opened = try cipher.openWithKey(file: file, key: vectorKey)
    check("Stored vector of \(row[1]) bytes opens", opened == plain)
  }

  for row in files {
    let plain = content(Int(row[1])!)
    let file = try BackupCipher(argon2id: fake.argon2id, random: CountingRandom())
      .sealWithKey(header: vectorHeader, key: vectorKey, plain: plain)
    let hash = hex(SHA256.hash(data: file))
    check("File vector of \(row[1]) bytes", file.count == Int(row[2])! && hash == row[3])
    let opened = try cipher.openWithKey(file: file, key: vectorKey)
    check("File vector of \(row[1]) bytes opens", opened == plain)
  }

  // Each key is derived through the cipher, from the passphrase as typed, with the reference
  // Argon2id: the file has the salt of the vector, and one chunk that cannot pass.
  for (index, row) in keys.enumerated() {
    let name = "Key vector \(index + 1)"
    let typed = String(decoding: unhex(row[1]), as: UTF8.self)
    let salt = unhex(row[2])
    let real = RecordingArgon2id()
    let opener = BackupCipher(argon2id: real.argon2id)
    let header = BackupFormat.header(version: 1, salt: salt)
    let probe = header + Data(count: overheadBytes + 1)
    let started = Date()
    let probeRefused = throwsError(WrongPassphraseOrDamagedError.self) {
      try opener.open(passphrase: typed, file: probe)
    }
    let milliseconds = Int(Date().timeIntervalSince(started) * 1000)
    check("\(name) refuses a chunk that does not pass", probeRefused)
    check("\(name), derived in \(milliseconds) ms", real.keys.map { hex($0) } == [row[3]])
    let nfc = Array(typed.precomposedStringWithCanonicalMapping.utf8)
    check("\(name) is derived from the passphrase in NFC and UTF-8", real.passwords == [nfc])

    // A file sealed under the key of the vector, as Android seals it, opens from the passphrase.
    let plain = content(1000)
    let file = try opener.sealWithKey(header: header, key: unhex(row[3]), plain: plain)
    let opened = try opener.open(passphrase: typed, file: file)
    check("\(name) opens a file sealed under its key", opened == plain)
  }

  // The second passphrase was typed with combining accents: Argon2id is not given what was typed.
  if keys.count == 2 {
    let typed = unhex(keys[1][1])
    let nfc = Array("un \u{e9}l\u{e9}phant rose \u{e0} v\u{e9}lo".utf8)
    let normalized = String(decoding: typed, as: UTF8.self).precomposedStringWithCanonicalMapping
    check("The second passphrase was typed with combining accents", typed != nfc)
    check("The second passphrase is derived from its NFC bytes", Array(normalized.utf8) == nfc)
  }
}

// A backup sealed and opened with the reference Argon2id, as on the phone.
func checkReferenceRoundTrip() throws {
  let real = RecordingArgon2id()
  let backups = BackupCipher(argon2id: real.argon2id)
  let plain = content(plainBytes + 10)
  let file = try backups.seal(passphrase: "correct horse battery staple", plain: plain)
  let opened = try backups.open(passphrase: "correct horse battery staple", file: file)
  check("Seals and opens with the reference Argon2id", opened == plain)
  let wrong = throwsError(WrongPassphraseOrDamagedError.self) {
    try backups.open(passphrase: "correct horse battery stapler", file: file)
  }
  check("Refuses a wrong passphrase with the reference Argon2id", wrong)
  check("Derives the same key for the same passphrase and salt", real.keys[0] == real.keys[1])
}

// Argon2idTest.kt of Android: the password is cleared, and a failure gives no key.
func checkArgon2idRules() throws {
  var password = Array("le chat".utf8)
  _ = try fake.argon2id.derive(
    password: &password, salt: vectorSalt, parameters: Argon2id.backupV1)
  check("Clears the password after a derivation", password.allSatisfy { $0 == 0 })

  let failing = Argon2id { _, _, _, _, _, key in
    key = [UInt8](repeating: 7, count: key.count)
    return false
  }
  var other = Array("le chat".utf8)
  let failed = throwsError(Argon2idError.self) {
    try failing.derive(password: &other, salt: vectorSalt, parameters: Argon2id.backupV1)
  }
  check("Throws when the derivation fails", failed)
  check("Clears the password after a failed derivation", other.allSatisfy { $0 == 0 })

  var short = Array("le chat".utf8)
  let refused = throwsError(InvalidBackupArgumentError.self) {
    try fake.argon2id.derive(password: &short, salt: [1, 2, 3], parameters: Argon2id.backupV1)
  }
  check("Refuses a salt of another length", refused)
}

// BackupCipherTest.kt of Android, test by test.
func checkCipher() throws {
  var roundTrips = true
  let lengths = [1, 2, plainBytes - 1, plainBytes, plainBytes + 1, 3 * plainBytes, 3 * plainBytes + 7]
  for length in lengths {
    let file = try sealed(length)
    let expected = headerBytes + length + BackupFormat.chunkCount(length) * 28
    let opened = try cipher.open(passphrase: passphrase, file: file)
    roundTrips = roundTrips && file.count == expected && opened == content(length)
  }
  check("Opens what it sealed, at every length around a chunk", roundTrips)

  let first = try sealed(100)
  let second = try sealed(100)
  let signed = hex(first.prefix(8)) == hex("flustbak".utf8)
  let version = first[8] == UInt8(BackupFormat.currentVersion)
  let newSalt = first.subdata(in: 9..<25) != second.subdata(in: 9..<25)
  check(
    "Writes the signature, the current version and a new salt and new nonces at each backup",
    headerBytes == 25 && signed && version && newSalt && first != second)

  let file = try sealed(100)
  var unsigned = true
  for position in 0..<BackupFormat.signatureBytes {
    unsigned = unsigned && isNotABackupWithoutDerivation(flipped(file, at: position))
  }
  // A backup of the first builds, without the signature, and text that is not a backup.
  let unsignedFile = file.subdata(in: BackupFormat.signatureBytes..<file.count)
  unsigned = unsigned && isNotABackupWithoutDerivation(unsignedFile)
  for text in ["flust", "flustbak", "I like big flustbak files"] {
    unsigned = unsigned && isNotABackupWithoutDerivation(Data(text.utf8))
  }
  check("Refuses a file without the signature before any derivation", unsigned)

  let thousand = try sealed(1000)
  let wrong = throwsError(WrongPassphraseOrDamagedError.self) {
    try cipher.open(passphrase: "le chien dort sur le radiateur", file: thousand)
  }
  check("Refuses a wrong passphrase", wrong)

  let decomposed = "un e\u{301}le\u{301}phant rose a\u{300} ve\u{301}lo"
  let composed = "un \u{e9}l\u{e9}phant rose \u{e0} v\u{e9}lo"
  let accents = try cipher.seal(passphrase: decomposed, plain: content(50))
  let openedAccents = try cipher.open(passphrase: composed, file: accents)
  check(
    "Gives the same key to the same words typed with combining accents",
    openedAccents == content(50))

  var zero = try sealed(100)
  zero[BackupFormat.versionOffset] = 0
  // No flust wrote a version 0: a newer flust cannot have made it.
  var versions = isNotABackupWithoutDerivation(zero)
  for version in [2, 255] {
    var later = try sealed(100)
    later[BackupFormat.versionOffset] = UInt8(version)
    let before = fake.passwords.count
    do {
      _ = try cipher.open(passphrase: passphrase, file: later)
      versions = false
    } catch let refusal as UnknownVersionError {
      versions = versions && refusal.version == version && fake.passwords.count == before
    } catch {
      versions = false
    }
  }
  check("Refuses a version it does not know before any derivation", versions)

  let long = try sealed(plainBytes + 10)
  var short = true
  // Empty, cut inside the header, then inside the nonce or the tag of the last chunk.
  let cuts = [
    0, 1, BackupFormat.versionOffset + 1, headerBytes, headerBytes + overheadBytes,
    headerBytes + chunkBytes + 5, headerBytes + chunkBytes + overheadBytes,
  ]
  for length in cuts {
    short = short && isNotABackupWithoutDerivation(cut(long, to: length))
  }
  check("Refuses a file too short for a backup before any derivation", short)

  let largest = headerBytes + BackupFormat.maxPlainBytes / plainBytes * chunkBytes
  let largestFits = BackupFormat.plainLength(largest) == BackupFormat.maxPlainBytes
  let aboveRefused = BackupFormat.plainLength(largest + overheadBytes + 1) == nil
  let hugeRefused = BackupFormat.plainLength(Int(Int32.max)) == nil
  check(
    "Knows no backup with more than 1 GiB of content",
    largestFits && aboveRefused && hugeRefused)

  let three = try sealed(2 * plainBytes + 10)
  let afterFirst = isRefused(cut(three, to: headerBytes + chunkBytes))
  let afterSecond = isRefused(cut(three, to: headerBytes + 2 * chunkBytes))
  check("Refuses a file cut after a chunk", afterFirst && afterSecond)

  let two = try sealed(plainBytes + 100)
  let lastByte = isRefused(cut(two, to: two.count - 1))
  let lastFifty = isRefused(cut(two, to: two.count - 50))
  check("Refuses a file cut inside its last chunk", lastByte && lastFifty)

  let secondChunk = headerBytes + chunkBytes
  var changed = true
  for position in [9, 24, 25, 38, 100, secondChunk - 1, secondChunk + 3, two.count - 1] {
    changed = changed && isRefused(flipped(two, at: position))
  }
  check("Refuses a file with a byte changed anywhere", changed)

  let full = try sealed(3 * plainBytes)
  let top = full.subdata(in: 0..<headerBytes)
  let parts: [Data] = (0..<3).map { index in
    full.subdata(in: (headerBytes + index * chunkBytes)..<(headerBytes + (index + 1) * chunkBytes))
  }
  let swapped: Data = top + parts[1] + parts[0] + parts[2]
  let repeated: Data = top + parts[0] + parts[0] + parts[2]
  let added: Data = top + parts[0] + parts[1] + parts[2] + parts[2]
  // The last chunk without the one before it.
  let skipped: Data = top + parts[0] + parts[2]
  check(
    "Refuses chunks that are swapped, repeated or added",
    isRefused(swapped) && isRefused(repeated) && isRefused(added) && isRefused(skipped))

  let otherHeader = BackupFormat.header(version: 1, salt: [UInt8](repeating: 9, count: 16))
  let twoChunks = content(2 * plainBytes)
  let ours = try cipher.sealWithKey(header: vectorHeader, key: vectorKey, plain: twoChunks)
  let theirs = try cipher.sealWithKey(header: otherHeader, key: vectorKey, plain: twoChunks)
  let mixed: Data =
    ours.subdata(in: 0..<secondChunk) + theirs.subdata(in: secondChunk..<theirs.count)
  let mixedRefused = throwsError(WrongPassphraseOrDamagedError.self) {
    try cipher.openWithKey(file: mixed, key: vectorKey)
  }
  let oursOpens = try cipher.openWithKey(file: ours, key: vectorKey) == twoChunks
  check("Refuses a chunk taken from another backup under the same key", mixedRefused && oursOpens)

  let ten = try sealed(10)
  let emptyPassphrase = throwsError(InvalidBackupArgumentError.self) {
    try cipher.seal(passphrase: "", plain: content(10))
  }
  let emptyBackup = throwsError(InvalidBackupArgumentError.self) {
    try cipher.seal(passphrase: passphrase, plain: Data())
  }
  let emptyOpen = throwsError(InvalidBackupArgumentError.self) {
    try cipher.open(passphrase: "", file: ten)
  }
  check("Refuses an empty passphrase and an empty backup", emptyPassphrase && emptyBackup && emptyOpen)

  // A slice keeps the indices of its buffer: the cipher reads it from its own start.
  let padded = try Data([0, 0, 0]) + sealed(500)
  let openedSlice = try cipher.open(passphrase: passphrase, file: padded[3...])
  check("Opens a file given as a slice of a larger buffer", openedSlice == content(500))
}

@main
enum BackupCheck {
  static func main() {
    do {
      try checkVectors(readVectors())
      try checkArgon2idRules()
      try checkCipher()
      try checkReferenceRoundTrip()
    } catch {
      print("FAILED: \(error)")
      failures += 1
    }
    exit(failures == 0 ? 0 : 1)
  }
}
