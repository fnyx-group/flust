import ManagedSettings
import XCTest

@testable import FlustFilter

// The rules of the kept apps, over a stand-in for Apple's store. These tests cannot show that the
// system keeps an app from being deleted, nor that it lets it go afterwards: only an iPhone does
// (docs/development/manual-checklist.md#ios).
final class KeptAppsTests: XCTestCase {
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

  private final class FakeStore: KeptAppsStore {
    private var value: Bool?
    // What the system keeps of what it is given.
    var keep: (Bool?) -> Bool? = { $0 }
    var clears = true
    private(set) var written: [Bool?] = []
    private(set) var clearings = 0

    init(_ value: Bool? = nil) { self.value = value }

    var denyAppRemoval: Bool? {
      get { value }
      set {
        written.append(newValue)
        value = keep(newValue)
      }
    }

    func clearAllSettings() {
      clearings += 1
      if clears { value = nil }
    }
  }

  private func make(
    _ store: FakeStore, _ status: FilterAuthorization = .approved
  ) -> KeptApps {
    KeptApps(authorization: FakeAuthorization(status), store: store)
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

  // Reading

  func testReadsWhatTheStoreHolds() async {
    let expected: [(Bool?, HeldPolicy)] = [(nil, .nothing), (false, .nothing), (true, .current)]
    for (value, policy) in expected {
      let held = await make(FakeStore(value)).held()
      XCTAssertEqual(held, policy)
    }
  }

  // On

  func testTurnsOnAndStaysOn() async throws {
    let store = FakeStore()
    let kept = make(store)

    try await kept.turnOn()
    try await kept.turnOn()

    XCTAssertEqual(store.denyAppRemoval, true)
    XCTAssertEqual(store.written, [true, true])
    XCTAssertEqual(store.clearings, 0)
  }

  func testTurnsOnOnlyWithTheAccessAndNeverAsksForIt() async {
    for status in [FilterAuthorization.notDetermined, .denied, .unknown] {
      let authorization = FakeAuthorization(status)
      let store = FakeStore()
      let kept = KeptApps(authorization: authorization, store: store)

      await assertFails(.notAuthorized) { try await kept.turnOn() }
      XCTAssertEqual(store.written, [], status.rawValue)
      XCTAssertEqual(authorization.requests, 0, status.rawValue)
    }
  }

  func testSaysWhenTheStoreDoesNotKeepIt() async {
    let store = FakeStore()
    store.keep = { _ in nil }

    await assertFails(.notApplied) { try await self.make(store).turnOn() }

    XCTAssertNil(store.denyAppRemoval)
  }

  // Clearing it would turn it off with no wait.
  func testTurningOnNeverClearsWhatWasThere() async {
    let store = FakeStore(true)
    store.keep = { _ in nil }

    await assertFails(.notRestored) { try await self.make(store).turnOn() }

    XCTAssertEqual(store.written, [true])
    XCTAssertEqual(store.clearings, 0)
  }

  func testTurnsNothingOnOnceItIsTurnedOffMeanwhile() async {
    let authorization = FakeAuthorization(.approved)
    let store = FakeStore()
    let kept = KeptApps(authorization: authorization, store: store)
    authorization.whileReading = { _ = try? await kept.turnOff() }

    await assertFails(.interrupted) { try await kept.turnOn() }

    XCTAssertNil(store.denyAppRemoval)
  }

  // Off

  func testTurnsOffBothWaysWhateverTheAccess() async throws {
    for status in [FilterAuthorization.approved, .denied, .notDetermined, .unknown] {
      let store = FakeStore(true)

      try await make(store, status).turnOff()

      XCTAssertNil(store.denyAppRemoval, status.rawValue)
      XCTAssertEqual(store.written, [nil], status.rawValue)
      XCTAssertEqual(store.clearings, 1, status.rawValue)
    }
  }

  func testEitherWayIsEnough() async throws {
    let unwritable = FakeStore(true)
    unwritable.keep = { _ in true }
    try await make(unwritable).turnOff()
    XCTAssertNil(unwritable.denyAppRemoval)

    let uncleared = FakeStore(true)
    uncleared.clears = false
    try await make(uncleared).turnOff()
    XCTAssertNil(uncleared.denyAppRemoval)
  }

  func testSaysWhenItCannotTurnOffAndCanTryAgain() async throws {
    let store = FakeStore(true)
    store.keep = { _ in true }
    store.clears = false
    let kept = make(store)

    await assertFails(.notCleared) { try await kept.turnOff() }
    let stuck = await kept.held()
    XCTAssertEqual(stuck, .current)

    store.clears = true
    try await kept.turnOff()
    let held = await kept.held()
    XCTAssertEqual(held, .nothing)
  }

  func testWritesAgainEvenWhenTheStoreReadsAsEmpty() async throws {
    let store = FakeStore()

    try await make(store).turnOff()

    XCTAssertEqual(store.written, [nil])
    XCTAssertEqual(store.clearings, 1)
  }

  // The others

  func testHasAStoreOfItsOwn() {
    XCTAssertEqual(ManagedSettingsStore.Name.keptApps.rawValue, "kept-apps")
    XCTAssertNotEqual(ManagedSettingsStore.Name.keptApps, .blockedApps)
    XCTAssertNotEqual(ManagedSettingsStore.Name.keptApps, .default)
  }
}
