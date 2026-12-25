import FamilyControls
import ManagedSettings
import XCTest

@testable import FlustFilter

// The rules of the iPhone filter, over a stand-in for Screen Time and with Apple's own types for the
// policy, the statuses and the errors. These tests cannot show that the system grants
// the authorization, keeps the policy or blocks a site: the flows of e2e/maestro/ios/ show the first
// two on a simulator, and an iPhone the rest (docs/development/testing.md#swift-on-ios).
final class ScreenTimeFilterTests: XCTestCase {
  private final class FakeAuthorization: ScreenTimeAuthorization {
    var current: FilterAuthorization
    var afterRequest = FilterAuthorization.approved
    var refusal: Error?
    // What happens while the status is being read.
    var whileReading: (() async -> Void)?
    // What happens before the person answers the request.
    var whileAsking: (() async -> Void)?
    private(set) var requests = 0

    init(_ current: FilterAuthorization) { self.current = current }

    @MainActor func status() async -> FilterAuthorization {
      await whileReading?()
      return current
    }

    @MainActor func requestIndividual() async throws {
      requests += 1
      await whileAsking?()
      if let refusal { throw refusal }
      current = afterRequest
    }
  }

  private final class FakeStore: FilterStore {
    private var held: WebContentSettings.FilterPolicy?
    // What the system keeps of a policy it is given.
    var keep: (WebContentSettings.FilterPolicy?) -> WebContentSettings.FilterPolicy? = { $0 }
    var clears = true
    // What an app reads as the name of a domain.
    var readName: (WebDomain) -> String? = { $0.domain }
    private(set) var writes = 0
    private(set) var clearings = 0

    init(_ held: WebContentSettings.FilterPolicy? = nil) { self.held = held }

    var blockedByFilter: WebContentSettings.FilterPolicy? {
      get { held }
      set {
        writes += 1
        held = keep(newValue)
      }
    }

    func clearAllSettings() {
      clearings += 1
      if clears { held = nil }
    }

    func name(of domain: WebDomain) -> String? { readName(domain) }
  }

  private static func names(_ count: Int) -> [String] {
    (0..<count).map { "site\($0).example" }
  }

  private static func policy(
    _ names: [String], except allowed: [String] = []
  ) -> WebContentSettings.FilterPolicy {
    .auto(
      Set(names.map { WebDomain(domain: $0) }),
      except: Set(allowed.map { WebDomain(domain: $0) }))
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

  // The names

  func testTheNamesOfTheAppFitTheCap() {
    XCTAssertEqual(ScreenTimeFilter.maxDomains, 45)
    XCTAssertTrue((1...ScreenTimeFilter.maxDomains).contains(FilterDomains.names.count))
    XCTAssertEqual(Set(FilterDomains.names).count, FilterDomains.names.count)
  }

  func testTakesAsManyNamesAsTheCap() async throws {
    let store = FakeStore()
    let filter = ScreenTimeFilter(
      authorization: FakeAuthorization(.approved), store: store, domains: Self.names(45))

    try await filter.turnOn()

    XCTAssertEqual(store.blockedByFilter, Self.policy(Self.names(45)))
  }

  func testRefusesMoreNamesThanTheCapOrNone() async {
    for count in [0, 46, 51] {
      let store = FakeStore()
      let filter = ScreenTimeFilter(
        authorization: FakeAuthorization(.approved), store: store, domains: Self.names(count))

      await assertFails(.badDomains) { try await filter.turnOn() }
      XCTAssertEqual(store.writes, 0, "\(count) names")
    }
  }

  // On

  func testTurnsOnAppleFilterWithTheNamesOfTheApp() async throws {
    let store = FakeStore()
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

    try await filter.turnOn()

    guard case .auto(let blocked, let allowed)? = store.blockedByFilter else {
      return XCTFail("Expected Apple's adult filter")
    }
    XCTAssertEqual(blocked.compactMap(\.domain).sorted(), FilterDomains.names.sorted())
    XCTAssertTrue(allowed.isEmpty)
    let held = await filter.heldPolicy()
    XCTAssertEqual(held, .current)
  }

  func testTurnsOnOverTheNamesOfAnEarlierVersion() async throws {
    let store = FakeStore(Self.policy(Self.names(3)))
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

    try await filter.turnOn()

    XCTAssertEqual(store.blockedByFilter, Self.policy(FilterDomains.names))
  }

  func testTurningOnNeedsTheAuthorizationAndNeverAsksForIt() async {
    for status in [FilterAuthorization.notDetermined, .denied, .unknown] {
      let authorization = FakeAuthorization(status)
      let store = FakeStore()
      let filter = ScreenTimeFilter(authorization: authorization, store: store)

      await assertFails(.notAuthorized) { try await filter.turnOn() }
      XCTAssertEqual(store.writes, 0, status.rawValue)
      XCTAssertEqual(authorization.requests, 0, status.rawValue)
    }
  }

  // The setter of Managed Settings says nothing when the system does not keep a policy.
  func testAStoreThatDoesNotKeepThePolicyIsAFailure() async {
    let kept: [(WebContentSettings.FilterPolicy?) -> WebContentSettings.FilterPolicy?] = [
      { _ in nil },
      { _ in WebContentSettings.FilterPolicy.none },
      { _ in .auto() },
      { _ in Self.policy(Array(FilterDomains.names.dropLast())) },
    ]
    for keep in kept {
      let store = FakeStore()
      store.keep = keep
      let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

      await assertFails(.notApplied) { try await filter.turnOn() }
      // Nothing of it is left running.
      XCTAssertNil(store.blockedByFilter)
    }
  }

  func testAFailureKeepsThePolicyThatWasThere() async {
    let earlier = Self.policy(Self.names(3))
    let store = FakeStore(earlier)
    store.keep = { $0 == earlier ? $0 : .auto() }
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

    await assertFails(.notApplied) { try await filter.turnOn() }

    XCTAssertEqual(store.blockedByFilter, earlier)
    XCTAssertEqual(store.clearings, 0)
  }

  func testAPolicyThatDoesNotComeBackSaysSo() async {
    let earlier = Self.policy(Self.names(3))
    let kept: [(WebContentSettings.FilterPolicy?) -> WebContentSettings.FilterPolicy?] = [
      { _ in nil },
      // Another policy, which reads as other, like the earlier one.
      { _ in .auto() },
    ]
    for keep in kept {
      let store = FakeStore(earlier)
      store.keep = keep
      let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

      await assertFails(.notRestored) { try await filter.turnOn() }
    }
  }

  func testAFailureThatCannotBeTakenBackSaysSo() async {
    let store = FakeStore()
    store.keep = { _ in .auto() }
    store.clears = false
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

    await assertFails(.notCleared) { try await filter.turnOn() }
  }

  // Apple documents that the name of a domain reads as nil in an app. The domains are then compared
  // as Apple's own values.
  func testTurnsOnWhenTheNamesCannotBeRead() async throws {
    let store = FakeStore()
    store.readName = { _ in nil }
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

    try await filter.turnOn()

    let held = await filter.heldPolicy()
    XCTAssertEqual(held, .current)
    store.blockedByFilter = Self.policy(Self.names(45))
    let other = await filter.heldPolicy()
    XCTAssertEqual(other, .other)
  }

  // The reverse: the system gives back other values, whose names are ours.
  func testTurnsOnWhenOnlyTheNamesAreTheSame() async throws {
    let given = Self.names(FilterDomains.names.count)
    let ours = Dictionary(uniqueKeysWithValues: zip(given, FilterDomains.names))
    let store = FakeStore()
    store.keep = { _ in Self.policy(given) }
    store.readName = { $0.domain.flatMap { ours[$0] } }
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

    try await filter.turnOn()

    XCTAssertNotEqual(store.blockedByFilter, Self.policy(FilterDomains.names))
    let held = await filter.heldPolicy()
    XCTAssertEqual(held, .current)
  }

  // Reading the status is a wait during which the filter can be turned off or erased.
  func testATurnOffDuringATurnOnWins() async throws {
    let authorization = FakeAuthorization(.approved)
    let store = FakeStore()
    let filter = ScreenTimeFilter(authorization: authorization, store: store)
    authorization.whileReading = { try? await filter.turnOff() }

    await assertFails(.interrupted) { try await filter.turnOn() }

    XCTAssertEqual(store.clearings, 1)
    XCTAssertEqual(store.writes, 0)
    XCTAssertNil(store.blockedByFilter)

    // Only that one: the filter can be turned on again afterwards.
    authorization.whileReading = nil
    try await filter.turnOn()
    XCTAssertEqual(store.blockedByFilter, Self.policy(FilterDomains.names))
  }

  // Off, and erasing everything

  func testTurnsOff() async throws {
    let store = FakeStore()
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)
    try await filter.turnOn()

    try await filter.turnOff()

    XCTAssertNil(store.blockedByFilter)
    let held = await filter.heldPolicy()
    XCTAssertEqual(held, .nothing)
  }

  // Erasing everything clears the store whether the filter was ever turned on or not.
  func testClearsWhateverTheAuthorizationAndNeverAsksForIt() async throws {
    for status in [FilterAuthorization.notDetermined, .denied, .approved, .unknown] {
      for policy in [nil, Self.policy(FilterDomains.names), Self.policy(Self.names(3))] {
        let authorization = FakeAuthorization(status)
        let store = FakeStore(policy)
        let filter = ScreenTimeFilter(authorization: authorization, store: store)

        try await filter.turnOff()

        XCTAssertEqual(store.clearings, 1, status.rawValue)
        XCTAssertNil(store.blockedByFilter, status.rawValue)
        XCTAssertEqual(authorization.requests, 0, status.rawValue)
      }
    }
  }

  func testAStoreThatKeepsThePolicyAfterAClearIsAFailure() async {
    let store = FakeStore(Self.policy(FilterDomains.names))
    store.clears = false
    let filter = ScreenTimeFilter(authorization: FakeAuthorization(.approved), store: store)

    await assertFails(.notCleared) { try await filter.turnOff() }
  }

  // The state

  func testReadsTheStateInEachAuthorizationWithoutAskingForIt() async {
    for status in [FilterAuthorization.notDetermined, .denied, .approved, .unknown] {
      let authorization = FakeAuthorization(status)
      let store = FakeStore(Self.policy(FilterDomains.names))
      let filter = ScreenTimeFilter(authorization: authorization, store: store)

      let read = await filter.authorizationStatus()
      let held = await filter.heldPolicy()

      XCTAssertEqual(read, status)
      XCTAssertEqual(held, .current, status.rawValue)
      XCTAssertEqual(authorization.requests, 0, status.rawValue)
      XCTAssertEqual(store.writes + store.clearings, 0, status.rawValue)
    }
  }

  func testSaysWhatTheStoreHolds() async {
    let cases: [(WebContentSettings.FilterPolicy?, HeldPolicy)] = [
      (nil, .nothing),
      (WebContentSettings.FilterPolicy.none, .nothing),
      (Self.policy(FilterDomains.names), .current),
      (Self.policy(FilterDomains.names.reversed()), .current),
      (.auto(), .other),
      (Self.policy(Self.names(45)), .other),
      (Self.policy(Array(FilterDomains.names.dropLast())), .other),
      (Self.policy(FilterDomains.names + ["more.example"]), .other),
      (Self.policy(FilterDomains.names, except: ["allowed.example"]), .other),
      (.specific(Set(FilterDomains.names.map { WebDomain(domain: $0) })), .other),
      (.all(except: []), .other),
    ]
    for (index, (policy, expected)) in cases.enumerated() {
      let filter = ScreenTimeFilter(
        authorization: FakeAuthorization(.approved), store: FakeStore(policy))

      let held = await filter.heldPolicy()
      XCTAssertEqual(held, expected, "case \(index)")
    }
  }

  func testReadsTheStatusesOfApple() {
    XCTAssertEqual(FilterAuthorization(AuthorizationStatus.notDetermined), .notDetermined)
    XCTAssertEqual(FilterAuthorization(AuthorizationStatus.denied), .denied)
    XCTAssertEqual(FilterAuthorization(AuthorizationStatus.approved), .approved)
  }

  // JavaScript reads these names: a change here is a change there.
  func testTheNamesJavaScriptReads() {
    XCTAssertEqual(
      [FilterAuthorization.notDetermined, .denied, .approved, .unknown].map(\.rawValue),
      ["not-determined", "denied", "approved", "unknown"])
    XCTAssertEqual(
      [HeldPolicy.nothing, .current, .other].map(\.rawValue), ["none", "current", "other"])
    XCTAssertEqual(
      [
        FilterFailure.notAuthorized, .badDomains, .notApplied, .notCleared, .notRestored,
        .interrupted,
      ].map(\.rawValue),
      [
        "not-authorized", "bad-domains", "not-applied", "not-cleared", "not-restored",
        "interrupted",
      ])
  }

  // The authorization

  func testARequestGivesTheAuthorizationThatFollows() async throws {
    let authorization = FakeAuthorization(.notDetermined)
    let store = FakeStore()
    let filter = ScreenTimeFilter(authorization: authorization, store: store)

    let approved = try await filter.requestAuthorization()
    XCTAssertEqual(approved, .approved)
    XCTAssertEqual(authorization.requests, 1)
    // Authorizing turns nothing on.
    XCTAssertEqual(store.writes, 0)

    authorization.afterRequest = .denied
    let denied = try await filter.requestAuthorization()
    XCTAssertEqual(denied, .denied)
  }

  // The TypeScript side counts on it: an erase does not wait for the person's answer. This says
  // nothing of what Apple's own store does during a request.
  func testARequestWithoutAnAnswerDoesNotKeepTheStoreFromBeingCleared() async throws {
    let authorization = FakeAuthorization(.notDetermined)
    let store = FakeStore(Self.policy(FilterDomains.names))
    let filter = ScreenTimeFilter(authorization: authorization, store: store)
    authorization.whileAsking = {
      try? await filter.turnOff()
      let status = await filter.authorizationStatus()
      let held = await filter.heldPolicy()
      XCTAssertEqual(status, .notDetermined)
      XCTAssertEqual(held, .nothing)
    }

    let approved = try await filter.requestAuthorization()

    // The late answer brings nothing back.
    XCTAssertEqual(approved, .approved)
    XCTAssertEqual(store.clearings, 1)
    XCTAssertEqual(store.writes, 0)
    XCTAssertNil(store.blockedByFilter)
  }

  func testGivesEachErrorOfAppleItsCode() async {
    let cases: [(Error, String)] = [
      (FamilyControlsError.authorizationCanceled, "canceled"),
      (FamilyControlsError.authenticationMethodUnavailable, "no-passcode"),
      (FamilyControlsError.invalidAccountType, "no-account"),
      (FamilyControlsError.networkError, "offline"),
      (FamilyControlsError.restricted, "restricted"),
      (FamilyControlsError.authorizationConflict, "conflict"),
      (FamilyControlsError.unavailable, "unavailable"),
      (FamilyControlsError.invalidArgument, "unavailable"),
      (NSError(domain: NSCocoaErrorDomain, code: 4099), "unavailable"),
    ]
    for (error, code) in cases {
      let authorization = FakeAuthorization(.notDetermined)
      authorization.refusal = error
      let filter = ScreenTimeFilter(authorization: authorization, store: FakeStore())

      do {
        _ = try await filter.requestAuthorization()
        XCTFail("Expected \(code)")
      } catch {
        XCTAssertEqual((error as? FilterFailure)?.rawValue, code)
      }
    }
  }
}
