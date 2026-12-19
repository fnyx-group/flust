import XCTest

@testable import FlustVideo

// Android's EraseMarkerTest.kt, on the file system of iOS. The syncs cannot be watched or made to
// fail from here: that F_FULLFSYNC reaches the storage is not something a simulator can show.
final class EraseMarkerTests: XCTestCase {
  private var folder: URL!

  private var marker: EraseMarker { EraseMarker(directory: folder) }
  private var file: URL { folder.appendingPathComponent(EraseMarker.name) }

  override func setUpWithError() throws {
    folder = FileManager.default.temporaryDirectory
      .appendingPathComponent("flust-erase-marker-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  override func tearDownWithError() throws {
    try? FileManager.default.setAttributes(
      [.posixPermissions: 0o700], ofItemAtPath: file.path)
    try? FileManager.default.removeItem(at: folder)
  }

  func testIsAbsentAtFirst() throws {
    XCTAssertFalse(try marker.exists())
  }

  func testHoldsNoDataAndOnlyTheAppCanReadIt() throws {
    try marker.write()

    XCTAssertTrue(try marker.exists())
    let attributes = try FileManager.default.attributesOfItem(atPath: file.path)
    XCTAssertEqual(attributes[.size] as? NSNumber, 0)
    XCTAssertEqual((attributes[.posixPermissions] as? NSNumber)?.intValue, 0o600)
    XCTAssertEqual(attributes[.type] as? FileAttributeType, .typeRegular)
  }

  func testCanBeWrittenAgain() throws {
    try marker.write()
    try marker.write()

    XCTAssertTrue(try marker.exists())
  }

  func testIsGoneOnceRemoved() throws {
    try marker.write()
    try marker.remove()

    XCTAssertFalse(try marker.exists())
    XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
  }

  func testRemovingAMarkerAlreadyGoneSucceeds() throws {
    try marker.remove()

    XCTAssertFalse(try marker.exists())
  }

  func testAMarkerThatStaysIsAFailure() throws {
    // A folder in its place cannot be unlinked, whatever the rights of the tests.
    try FileManager.default.createDirectory(
      at: file.appendingPathComponent("inside"), withIntermediateDirectories: true)

    XCTAssertThrowsError(try marker.remove()) { error in
      XCTAssertEqual((error as NSError).domain, NSPOSIXErrorDomain)
    }
  }

  // Neither answer would be safe here: see EraseMarker. A file where the folder should be cannot be
  // listed, and is there.
  func testAFolderThatCannotBeReadIsNeitherAnswer() throws {
    let notAFolder = folder.appendingPathComponent("file")
    try Data([1]).write(to: notAFolder)

    XCTAssertThrowsError(try EraseMarker(directory: notAFolder).exists())
  }

  // Unlike Android, a folder that is not there holds no marker: that is known, not guessed. A
  // launch with no Application Support yet must not fail for it.
  func testAFolderThatIsNotThereHoldsNoMarker() throws {
    let missing = EraseMarker(directory: folder.appendingPathComponent("missing"))

    XCTAssertFalse(try missing.exists())
    XCTAssertNoThrow(try missing.remove())
  }

  // Only a write creates the folder, through inApplicationSupport(creating: true).
  func testAWriteIntoAFolderThatIsNotThereFails() {
    let missing = EraseMarker(directory: folder.appendingPathComponent("missing"))

    XCTAssertThrowsError(try missing.write()) { error in
      XCTAssertEqual((error as NSError).domain, NSPOSIXErrorDomain)
      XCTAssertEqual((error as NSError).code, Int(ENOENT))
    }
  }

  // Only the names are read: a marker whose content cannot be read, as when the data protection of
  // a locked phone hides it, is still found. The simulator keeps no data protection, so the
  // permissions stand in for it.
  func testIsFoundEvenWhenItsContentCannotBeRead() throws {
    try marker.write()
    try FileManager.default.setAttributes([.posixPermissions: 0], ofItemAtPath: file.path)

    XCTAssertNil(FileManager.default.contents(atPath: file.path))
    XCTAssertTrue(try marker.exists())
  }

  func testLivesInApplicationSupport() throws {
    let marker = try EraseMarker.inApplicationSupport(creating: false)
    let expected = try XCTUnwrap(
      FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first)

    XCTAssertEqual(marker.directory.standardizedFileURL, expected.standardizedFileURL)
  }
}
