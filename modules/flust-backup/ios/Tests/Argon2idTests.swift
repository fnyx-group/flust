import XCTest

@testable import FlustBackup

// Android's Argon2idTest.kt: the rules around the derivation, with the reference code replaced.
final class Argon2idTests: XCTestCase {
  private struct Call {
    let password: [UInt8]
    let salt: [UInt8]
    let parameters: Argon2Parameters
  }

  private var calls: [Call] = []

  private func argon2id(result: Bool = true) -> Argon2id {
    Argon2id { password, salt, memoryKib, passes, lanes, key in
      self.calls.append(
        Call(
          password: password.map { $0 }, salt: salt.map { $0 },
          parameters: Argon2Parameters(memoryKib: memoryKib, passes: passes, lanes: lanes)))
      if result { key = [UInt8](repeating: 7, count: key.count) }
      return result
    }
  }

  func testPassesTheParametersOfTheFormatVersionToTheReferenceCode() throws {
    var password = Array("pass".utf8)

    let key = try argon2id().derive(
      password: &password, salt: [UInt8](repeating: 2, count: 16), parameters: Argon2id.backupV1)

    XCTAssertEqual(key, [UInt8](repeating: 7, count: 32))
    XCTAssertEqual(calls.count, 1)
    XCTAssertEqual(calls.first?.password, Array("pass".utf8))
    XCTAssertEqual(calls.first?.salt, [UInt8](repeating: 2, count: 16))
    XCTAssertEqual(
      calls.first?.parameters, Argon2Parameters(memoryKib: 65536, passes: 3, lanes: 4))
    XCTAssertEqual(BackupFormat.parameters(1), Argon2id.backupV1)
    XCTAssertNil(BackupFormat.parameters(0))
    XCTAssertNil(BackupFormat.parameters(2))
  }

  func testClearsThePasswordAfterADerivation() throws {
    var password = Array("pass".utf8)

    _ = try argon2id().derive(
      password: &password, salt: [UInt8](repeating: 0, count: 16), parameters: Argon2id.backupV1)

    XCTAssertTrue(password.allSatisfy { $0 == 0 })
  }

  func testClearsThePasswordAndThrowsWhenTheDerivationFails() {
    var password = Array("pass".utf8)

    assertThrows(
      Argon2idError.self,
      try argon2id(result: false).derive(
        password: &password, salt: [UInt8](repeating: 0, count: 16),
        parameters: Argon2id.backupV1))
    XCTAssertTrue(password.allSatisfy { $0 == 0 })
  }

  func testRefusesASaltThatIsNot16BytesLongAndStillClearsThePassword() {
    var password = Array("pass".utf8)

    assertThrows(
      InvalidBackupArgumentError.self,
      try argon2id().derive(
        password: &password, salt: [UInt8](repeating: 0, count: 8),
        parameters: Argon2id.backupV1))
    XCTAssertTrue(calls.isEmpty)
    XCTAssertTrue(password.allSatisfy { $0 == 0 })
  }

  // wipe goes through memset_s, which the compiler may not drop.
  func testWipeClearsTheBytesInPlace() {
    var bytes: [UInt8] = [1, 2, 3, 4]

    wipe(&bytes)

    XCTAssertEqual(bytes, [0, 0, 0, 0])
  }
}

// The reference code itself, through flust's function, on the iOS runtime: the vectors of
// modules/flust-backup/check/argon2id_check.c, which scripts/argon2-ios-check.sh runs on the Mac.
final class Argon2idNativeTests: XCTestCase {
  private func derive(
    password: [UInt8], secret: [UInt8], associated: [UInt8], memoryKib: UInt32 = 32
  ) -> [UInt8]? {
    let salt = [UInt8](repeating: 2, count: 16)
    var key = [UInt8](repeating: 0, count: 32)
    let derived = flust_argon2id(
      password, password.count, salt, salt.count, secret, secret.count, associated,
      associated.count, memoryKib, 3, 4, 1, &key, key.count)
    return derived == 1 ? key : nil
  }

  // RFC 9106, section 5.3.
  func testGivesTheArgon2idVectorOfRFC9106() {
    let key = derive(
      password: [UInt8](repeating: 1, count: 32), secret: [UInt8](repeating: 3, count: 8),
      associated: [UInt8](repeating: 4, count: 12))

    XCTAssertEqual(
      key.map { hex($0) }, "0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659")
  }

  func testGivesTheVectorWithoutAPassword() {
    let key = derive(password: [], secret: [], associated: [])

    XCTAssertEqual(
      key.map { hex($0) }, "0a34f1abde67086c82e785eaf17c68382259a264f4e61b91cd2763cb75ac189a")
  }

  // Too little memory for 4 lanes: the reference code refuses, and the key stays cleared.
  func testRefusesParametersTheReferenceCodeRefuses() {
    XCTAssertNil(derive(password: [1], secret: [], associated: [], memoryKib: 1))

    var key = [UInt8](repeating: 9, count: 32)
    let derived = Argon2idNative.derive(
      password: [1], salt: [UInt8](repeating: 2, count: 16), memoryKib: 1, passes: 3, lanes: 4,
      key: &key)
    XCTAssertFalse(derived)
    XCTAssertEqual(key, [UInt8](repeating: 0, count: 32))
  }

  // Parameters that do not fit the C function's types are refused before it is called.
  func testRefusesParametersOutsideTheRangeOfTheFunction() {
    var key = [UInt8](repeating: 0, count: 32)
    let salt = [UInt8](repeating: 2, count: 16)

    XCTAssertFalse(
      Argon2idNative.derive(
        password: [1], salt: salt, memoryKib: -1, passes: 3, lanes: 4, key: &key))
    XCTAssertFalse(
      Argon2idNative.derive(
        password: [1], salt: salt, memoryKib: 65536, passes: Int(UInt32.max) + 1, lanes: 4,
        key: &key))
  }
}
