import XCTest

@testable import FlustBackup

// The helpers of Files.swift that need no dialog: the temporary copy of a save, the bounded read
// and the read back, on the file system of iOS. The dialogs themselves are checked on an iPhone
// (docs/development/manual-checklist.md#ios).
final class FilesTests: XCTestCase {
  private var folder: URL!

  override func setUpWithError() throws {
    folder = FileManager.default.temporaryDirectory
      .appendingPathComponent("flust-files-tests-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  override func tearDownWithError() throws {
    try? FileManager.default.removeItem(at: folder)
    SaveCopy.removeAll()
  }

  private func file(_ name: String, holding data: Data) throws -> URL {
    let url = folder.appendingPathComponent(name)
    try data.write(to: url)
    return url
  }

  // ClearedBytes

  func testClearedBytesClearsItsBytesInPlace() {
    let bytes = ClearedBytes(content(1000))

    bytes.clear()

    XCTAssertEqual(bytes.data, Data(count: 1000))
  }

  // The bytes are cleared where they are, not in a copy: the memory that held the content is the
  // memory that is zeroed, so no clear copy of it is left behind.
  func testClearsTheBytesInTheBufferThatHoldsThem() {
    let bytes = ClearedBytes(content(1000))
    let before = bytes.data.withUnsafeBytes { UInt(bitPattern: $0.baseAddress) }

    bytes.clear()

    XCTAssertEqual(bytes.data.withUnsafeBytes { UInt(bitPattern: $0.baseAddress) }, before)
    XCTAssertEqual(bytes.data, Data(count: 1000))
  }

  func testClearsLaterOnTheQueueOfTheCall() {
    let queue = DispatchQueue(label: "org.fnyxgroup.flust.backup.tests")
    let bytes = ClearedBytes(content(100))
    queue.suspend()

    bytes.clearLater(on: queue)

    XCTAssertEqual(bytes.data, content(100))
    queue.resume()
    queue.sync {}
    XCTAssertEqual(bytes.data, Data(count: 100))
  }

  func testClearsLaterOnTheMainQueueByDefault() {
    let bytes = ClearedBytes(content(100))
    let done = expectation(description: "The main queue ran")

    bytes.clearLater()
    DispatchQueue.main.async { done.fulfill() }

    wait(for: [done], timeout: 5)
    XCTAssertEqual(bytes.data, Data(count: 100))
  }

  // SaveCopy

  func testWritesEachSaveInAFolderOfItsOwnUnderItsOwnName() throws {
    let first = try SaveCopy.write(content(100), named: "flust-backup.flust")
    let second = try SaveCopy.write(content(200), named: "flust-backup.flust")

    XCTAssertEqual(first.lastPathComponent, "flust-backup.flust")
    XCTAssertNotEqual(first.deletingLastPathComponent(), second.deletingLastPathComponent())
    XCTAssertEqual(FileManager.default.contents(atPath: first.path), content(100))
    XCTAssertEqual(FileManager.default.contents(atPath: second.path), content(200))
    let saves = FileManager.default.temporaryDirectory.appendingPathComponent("flust-save")
    XCTAssertEqual(
      first.deletingLastPathComponent().deletingLastPathComponent().standardizedFileURL,
      saves.standardizedFileURL)
  }

  func testKeepsOnlyTheLastPartOfTheName() throws {
    let copy = try SaveCopy.write(content(10), named: "../../Documents/flust.txt")

    XCTAssertEqual(copy.lastPathComponent, "flust.txt")
    XCTAssertEqual(
      copy.deletingLastPathComponent().deletingLastPathComponent().lastPathComponent,
      "flust-save")
  }

  func testRemovesACopyWithItsFolder() throws {
    let copy = try SaveCopy.write(content(10), named: "flust.txt")

    SaveCopy.remove(copy)

    XCTAssertFalse(FileManager.default.fileExists(atPath: copy.deletingLastPathComponent().path))
  }

  func testRemovesEverySaveALaunchFinds() throws {
    let first = try SaveCopy.write(content(10), named: "a.txt")
    let second = try SaveCopy.write(content(10), named: "b.txt")

    SaveCopy.removeAll()

    XCTAssertFalse(FileManager.default.fileExists(atPath: first.path))
    XCTAssertFalse(FileManager.default.fileExists(atPath: second.path))
  }

  // Readable only while the phone is unlocked. The simulator keeps no data protection, so it may
  // not report the class at all.
  func testWritesTheCopyWithCompleteProtection() throws {
    let copy = try SaveCopy.write(content(10), named: "flust.txt")
    let attributes = try FileManager.default.attributesOfItem(atPath: copy.path)

    guard let protection = attributes[.protectionKey] as? FileProtectionType else {
      throw XCTSkip("This system reports no data protection class")
    }
    XCTAssertEqual(protection, .complete)
  }

  // BoundedRead

  func testReadsAWholeFileUpToTheLimit() throws {
    let length = 3 * 64 * 1024 + 5
    let url = try file("chosen", holding: content(length))

    XCTAssertEqual(try BoundedRead.read(url, limit: length, waitingAtMost: 30), content(length))
    XCTAssertEqual(
      try BoundedRead.read(url, limit: length, waitingAtMost: 30, clearing: true), content(length))
  }

  func testRefusesAFileLongerThanTheLimit() throws {
    let url = try file("chosen", holding: content(100_001))

    XCTAssertThrowsError(try BoundedRead.read(url, limit: 100_000, waitingAtMost: 30)) { error in
      XCTAssertEqual(error as? BoundedRead.Failure, .tooLarge)
    }
    XCTAssertThrowsError(
      try BoundedRead.read(url, limit: 100_000, waitingAtMost: 30, clearing: true)
    ) { error in
      XCTAssertEqual(error as? BoundedRead.Failure, .tooLarge)
    }
  }

  func testFailsOnAFileThatIsNotThere() {
    let missing = folder.appendingPathComponent("missing")

    XCTAssertThrowsError(try BoundedRead.read(missing, limit: 100, waitingAtMost: 30))
  }

  // A provider that stops giving bytes fails the read at its next chunk once the wait is over, and
  // the coordination, granted long before, does not end it. Here a pipe gives a first chunk at once
  // and the rest after the wait.
  func testFailsAReadThatRunsPastItsWait() throws {
    let pipe = folder.appendingPathComponent("slow")
    XCTAssertEqual(mkfifo(pipe.path, 0o600), 0)
    // Opened for reading and writing, so that opening it never waits for the other end.
    let writer = open(pipe.path, O_RDWR)
    XCTAssertGreaterThanOrEqual(writer, 0)
    let chunk = content(1000)
    _ = chunk.withUnsafeBytes { Darwin.write(writer, $0.baseAddress, $0.count) }
    DispatchQueue.global().asyncAfter(deadline: .now() + 2) {
      _ = chunk.withUnsafeBytes { Darwin.write(writer, $0.baseAddress, $0.count) }
      close(writer)
    }

    XCTAssertThrowsError(try BoundedRead.read(pipe, limit: 10_000, waitingAtMost: 0.5)) { error in
      XCTAssertEqual(error as? BoundedRead.Failure, .tooSlow)
    }
  }

  // VerifiedCopy

  func testAcceptsASavedFileThatReadsBackTheSame() throws {
    let url = try file("saved", holding: content(70_000))

    XCTAssertNoThrow(try VerifiedCopy.check(url, holds: content(70_000)))
  }

  func testLeavesUncheckedAFileThatReadsBackDifferent() throws {
    let changed = try file("changed", holding: flipped(content(1000), at: 500))
    let shorter = try file("shorter", holding: content(999))
    let longer = try file("longer", holding: content(1001))
    let missing = folder.appendingPathComponent("missing")

    for url in [changed, shorter, longer, missing] {
      assertThrows(
        VerifiedCopy.LeftUnchecked.self, try VerifiedCopy.check(url, holds: content(1000)))
    }
  }
}
