import FamilyControls
import ManagedSettings
import XCTest

@testable import FlustFilter

// The rules of the blocked apps, over a stand-in for Apple's store that holds plain texts. These
// tests cannot show that the system reads Apple's values back, keeps them or blocks an app: only an
// iPhone does (docs/development/manual-checklist.md#ios).
final class AppBlocksTests: XCTestCase {
  private final class FakeAuthorization: ScreenTimeAuthorization {
    var current: FilterAuthorization
    // What happens while the status is being read.
    var whileReading: (() async -> Void)?
    private(set) var requests = 0

    init(_ current: FilterAuthorization) { self.current = current }

    @MainActor func status() async -> FilterAuthorization {
      await whileReading?()
      return current
    }

    @MainActor func requestIndividual() async throws { requests += 1 }
  }

  private final class FakeStore: BlockStore {
    private(set) var items: BlockedItems
    // What the system keeps of what it is given.
    var keep: (BlockedItems) -> BlockedItems = { $0 }
    var clears = true
    var reads = true
    // Whether a write says that it failed, as when a value is not one of Apple's.
    var refuses: (BlockedItems) -> Bool = { _ in false }
    private(set) var writes = 0
    private(set) var clearings = 0

    init(_ items: BlockedItems = .nothing) { self.items = items }

    func read() throws -> BlockedItems {
      guard reads else { throw CocoaError(.coderReadCorrupt) }
      return items
    }

    func write(_ items: BlockedItems) throws {
      writes += 1
      if refuses(items) { throw FilterFailure.notApplied }
      self.items = keep(items)
    }

    func clearAllSettings() {
      clearings += 1
      if clears { items = .nothing }
    }
  }

  private static let some = BlockedItems(apps: ["a"], categories: ["social"], sites: ["site"])

  private func make(
    _ store: FakeStore, _ status: FilterAuthorization = .approved
  ) -> AppBlocks {
    AppBlocks(authorization: FakeAuthorization(status), store: store)
  }

  private func assertFails(
    _ expected: FilterFailure, file: StaticString = #filePath, line: UInt = #line,
    _ work: () async throws -> Void
  ) async {
    do {
      try await work()
      XCTFail("Expected \(expected.rawValue)", file: file, line: line)
    } catch {
      XCTAssertEqual(error as? FilterFailure, expected, file: file, line: line)
    }
  }

  // Adding

  func testAddsToWhatIsHeldAndRemovesNothing() async throws {
    let store = FakeStore(Self.some)

    try await make(store).add(BlockedItems(apps: ["b"]))

    XCTAssertEqual(store.items, Self.some.union(BlockedItems(apps: ["b"])))
  }

  // What is held may be void, after the access was removed and given back.
  func testWritesEvenWhenEverythingIsHeld() async throws {
    let store = FakeStore(Self.some)

    try await make(store).add(BlockedItems(apps: ["a"]))

    XCTAssertEqual(store.writes, 1)
    XCTAssertEqual(store.items, Self.some)
  }

  func testAddsOnlyWithTheAccessAndNeverAsksForIt() async {
    for status in [FilterAuthorization.notDetermined, .denied, .unknown] {
      let authorization = FakeAuthorization(status)
      let store = FakeStore()
      let blocks = AppBlocks(authorization: authorization, store: store)

      await assertFails(.notAuthorized) { try await blocks.add(Self.some) }
      XCTAssertEqual(store.writes, 0)
      XCTAssertEqual(authorization.requests, 0)
    }
  }

  func testTakesAsManyOfEachAsAppleDoesAndNoMore() async throws {
    let names = { (count: Int) in Set((0..<count).map { "item\($0)" }) }
    let store = FakeStore()
    try await make(store).add(
      BlockedItems(apps: names(50), categories: names(50), sites: names(50)))
    XCTAssertEqual(store.items.apps.count, 50)

    await assertFails(.tooMany) { try await self.make(store).add(BlockedItems(apps: ["more"])) }
    XCTAssertEqual(store.items.apps.count, 50)
    XCTAssertEqual(store.writes, 1)
  }

  func testSaysWhenTheStoreDoesNotKeepWhatItIsGiven() async {
    let store = FakeStore()
    store.keep = { _ in BlockedItems(apps: ["a"]) }

    await assertFails(.notApplied) { try await self.make(store).add(Self.some) }

    XCTAssertEqual(store.items, .nothing)
    XCTAssertEqual(store.clearings, 1)
  }

  // Clearing it would unblock with no wait.
  func testPutsBackWhatWasHeldWhenAnAdditionDoesNotHold() async {
    let store = FakeStore(Self.some)
    store.keep = { $0 == Self.some ? $0 : .nothing }

    await assertFails(.notApplied) {
      try await self.make(store).add(BlockedItems(apps: ["b"]))
    }

    XCTAssertEqual(store.items, Self.some)
    XCTAssertEqual(store.clearings, 0)
  }

  func testPutsBackWhatWasHeldWhenAValueIsNotOneOfApple() async {
    let store = FakeStore(Self.some)
    store.refuses = { $0 != Self.some }

    await assertFails(.notApplied) {
      try await self.make(store).add(BlockedItems(apps: ["b"]))
    }

    XCTAssertEqual(store.items, Self.some)
  }

  func testSaysWhenWhatWasHeldDoesNotComeBack() async {
    let store = FakeStore(Self.some)
    store.keep = { _ in .nothing }

    await assertFails(.notRestored) {
      try await self.make(store).add(BlockedItems(apps: ["b"]))
    }
  }

  func testAddsNothingOnceEverythingIsClearedMeanwhile() async {
    let authorization = FakeAuthorization(.approved)
    let store = FakeStore(Self.some)
    let blocks = AppBlocks(authorization: authorization, store: store)
    authorization.whileReading = { _ = try? await blocks.clear() }

    await assertFails(.interrupted) { try await blocks.add(BlockedItems(apps: ["b"])) }

    XCTAssertEqual(store.items, .nothing)
  }

  // Removing

  func testRemovesTheseItemsAloneWhateverTheAccess() async throws {
    for status in [FilterAuthorization.approved, .denied, .notDetermined] {
      let store = FakeStore(Self.some)

      try await make(store, status).remove(BlockedItems(apps: ["a"], sites: ["other"]))

      XCTAssertEqual(store.items, BlockedItems(categories: ["social"], sites: ["site"]))
    }
  }

  func testDoesNotTakeAnAppForACategoryWithTheSameText() async throws {
    let store = FakeStore(Self.some)

    try await make(store).remove(BlockedItems(categories: ["a"]))

    XCTAssertEqual(store.items, Self.some)
    XCTAssertEqual(store.writes, 0)
  }

  func testClearsTheStoreWithTheLastItem() async throws {
    let store = FakeStore(Self.some)

    try await make(store).remove(Self.some)

    XCTAssertEqual(store.items, .nothing)
    XCTAssertEqual(store.clearings, 1)
  }

  func testKeepsEverythingWhenARemovalDoesNotHold() async {
    let store = FakeStore(Self.some)
    store.keep = { $0 == Self.some ? $0 : .nothing }

    await assertFails(.notApplied) {
      try await self.make(store).remove(BlockedItems(apps: ["a"]))
    }

    XCTAssertEqual(store.items, Self.some)
  }

  // Clearing

  func testClearsWhateverTheAccessAndSaysWhenItCannot() async throws {
    let store = FakeStore(Self.some)
    try await make(store, .denied).clear()
    XCTAssertEqual(store.items, .nothing)

    let stuck = FakeStore(Self.some)
    stuck.clears = false
    await assertFails(.notCleared) { try await self.make(stuck).clear() }
  }

  func testDoesNotTakeAStoreItCannotReadForAnEmptyOne() async {
    let store = FakeStore(Self.some)
    store.reads = false
    let blocks = make(store)

    await assertFails(.unavailable) { _ = try await blocks.held() }
    await assertFails(.unavailable) { try await blocks.add(BlockedItems(apps: ["b"])) }
    await assertFails(.unavailable) { try await blocks.remove(BlockedItems(apps: ["a"])) }
    await assertFails(.notCleared) { try await blocks.clear() }
    XCTAssertEqual(store.writes, 0)
  }

  // The filter

  func testTheFilterAndTheBlockedAppsHaveStoresOfTheirOwn() {
    XCTAssertNotEqual(ManagedSettingsStore.Name.blockedApps, .default)
    XCTAssertEqual(ManagedSettingsStore.Name.blockedApps.rawValue, "blocked-apps")
  }

  // Values

  func testGoesToJavaScriptAndBack() {
    XCTAssertEqual(BlockedItems(Self.some.lists), Self.some)
    XCTAssertEqual(BlockedItems([:]), .nothing)
  }

  private struct Value: Codable, Hashable {
    let data: Data
    let kind: Int
  }

  func testWritesAValueAsATextThatReadsBack() throws {
    let values: Set<Value> = [Value(data: Data([0, 1, 255]), kind: 1), Value(data: Data(), kind: 2)]

    let texts = try OpaqueValue.texts(values)

    XCTAssertEqual(texts.count, 2)
    XCTAssertEqual(try OpaqueValue.texts(values), texts)
    XCTAssertEqual(try OpaqueValue.values(texts), values)
    XCTAssertThrowsError(try OpaqueValue.values(["garbage"]) as Set<Value>)
  }

  // Otherwise the same choice would read as another one, and start a request.
  func testAValueKeepsTheTextItAlreadyHas() throws {
    let known = #"{ "kind": 1, "data": "AAH/" }"#
    let same = Value(data: Data([0, 1, 255]), kind: 1)
    let other = Value(data: Data(), kind: 2)

    XCTAssertNotEqual(try OpaqueValue.texts([same]), [known])
    XCTAssertEqual(try OpaqueValue.texts([same], known: [known, "garbage"]), [known])
    XCTAssertEqual(
      try OpaqueValue.texts([same, other], known: [known]),
      try OpaqueValue.texts([other]).union([known]))
  }

  func testAnEmptyChoiceGivesNothing() throws {
    XCTAssertEqual(try BlockedItems(FamilyActivitySelection()), .nothing)
    XCTAssertEqual(try BlockedItems(BlockedItems.nothing.selection()), .nothing)
  }

  // The picker

  func testThePickerEndsOnce() {
    var endings: [Int] = []
    let ending = OneEnding<Int> { endings.append($0) }

    ending(1)
    ending(2)

    XCTAssertEqual(endings, [1])
  }
}
