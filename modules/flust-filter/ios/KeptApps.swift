// The setting that keeps apps from being deleted, held by a Managed Settings store of its own, which
// the system applies whether flust runs or not. It covers every app of the iPhone, flust included:
// Apple has none for a single app. The filter and the blocked apps have other stores, and none ever
// writes to another's (docs/decisions/0077-keep-apps-on-iphone.md). The store is behind the protocol
// below, so that these rules are tested without Screen Time (Tests/KeptAppsTests.swift).

protocol KeptAppsStore: AnyObject {
  // Nil when flust sets nothing.
  var denyAppRemoval: Bool? { get set }
  func clearAllSettings()
}

// An actor, so that a change of the store and the check that follows it are never mixed with
// another change.
actor KeptApps {
  private let authorization: ScreenTimeAuthorization
  private let store: KeptAppsStore
  // How many times it was turned off, for turnOn to see that it was during its wait.
  private var stops = 0

  init(authorization: ScreenTimeAuthorization, store: KeptAppsStore) {
    self.authorization = authorization
    self.store = store
  }

  // Neither of these two asks for anything: they only read.
  func authorizationStatus() async -> FilterAuthorization {
    await authorization.status()
  }

  func held() -> HeldPolicy {
    store.denyAppRemoval == true ? .current : .nothing
  }

  // Never asks for the authorization itself. Without it the system applies nothing, whatever the
  // store answers, so that is a failure too.
  func turnOn() async throws {
    let stopsBefore = stops
    let status = await authorization.status()
    // Another call can run during that wait. What was turned off meanwhile, or erased with
    // everything, stays off.
    guard stops == stopsBefore else { throw FilterFailure.interrupted }
    guard status == .approved else { throw FilterFailure.notAuthorized }
    let before = held()
    store.denyAppRemoval = true
    // The setter reports no error: only the store can tell.
    guard held() == .current else {
      // What was there before is never cleared, since that would turn it off without its wait.
      guard before == .nothing else { throw FilterFailure.notRestored }
      try empty()
      throw FilterFailure.notApplied
    }
  }

  // Whatever the authorization, as for the filter. Also what erasing everything calls. It writes
  // even when the store already reads as empty, so that trying again is never skipped.
  func turnOff() throws {
    stops += 1
    try empty()
  }

  // Both ways: a developer reports a setting that stayed after it was turned off.
  private func empty() throws {
    store.denyAppRemoval = nil
    store.clearAllSettings()
    guard held() == .nothing else { throw FilterFailure.notCleared }
  }
}
