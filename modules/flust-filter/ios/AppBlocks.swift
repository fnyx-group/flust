// The apps, categories and sites the person blocks, held by a Managed Settings store of their own,
// which the system applies whether flust runs or not. The filter has another store: neither ever
// writes to the other's (docs/decisions/0071-block-apps-on-iphone.md). The store is behind the
// protocol below, so that these rules are tested without Screen Time (Tests/AppBlocksTests.swift).

protocol BlockStore: AnyObject {
  // Throws when what is held cannot be read.
  func read() throws -> BlockedItems
  // Throws when the values cannot be read back as Apple's, or when only a part of them is held
  // afterwards. The rest of a failure shows only by reading.
  func write(_ items: BlockedItems) throws
  func clearAllSettings()
}

// An actor, so that a change of the store and the check that follows it are never mixed with
// another change.
//
// Adding and removing are two calls, and adding never removes: what waits before it goes is decided
// in JavaScript, and a mistake there in what to add cannot unblock anything.
actor AppBlocks {
  private let authorization: ScreenTimeAuthorization
  private let store: BlockStore
  // How many times everything was unblocked, for add to see that it was during its wait.
  private var clearings = 0

  init(authorization: ScreenTimeAuthorization, store: BlockStore) {
    self.authorization = authorization
    self.store = store
  }

  // Neither of these two asks for anything: they only read.
  func authorizationStatus() async -> FilterAuthorization {
    await authorization.status()
  }

  func held() throws -> BlockedItems {
    do {
      return try store.read()
    } catch {
      throw FilterFailure.unavailable
    }
  }

  // Never asks for the authorization itself. Without it the system applies nothing, whatever the
  // store answers, so that is a failure too.
  //
  // It writes even what is held already: after the access was removed and given back, the store may
  // hold values that no longer block, equal to the ones just chosen.
  func add(_ items: BlockedItems) async throws {
    let clearingsBefore = clearings
    let status = await authorization.status()
    // Another call can run during that wait. What was erased with everything meanwhile stays so.
    guard clearings == clearingsBefore else { throw FilterFailure.interrupted }
    guard status == .approved else { throw FilterFailure.notAuthorized }
    let before = try held()
    let next = before.union(items)
    guard next.fits else { throw FilterFailure.tooMany }
    try change(from: before, to: next)
  }

  // Whatever the authorization, as for clear. An item that is not held is ignored.
  func remove(_ items: BlockedItems) throws {
    let before = try held()
    let next = before.subtracting(items)
    guard next != before else { return }
    if next.isEmpty {
      try clear()
    } else {
      try change(from: before, to: next)
    }
  }

  // Also what erasing everything calls.
  func clear() throws {
    clearings += 1
    store.clearAllSettings()
    guard holds(.nothing) else { throw FilterFailure.notCleared }
  }

  // The setters report no error: only the store can tell. When it does not hold what was written,
  // what was there before comes back, since clearing it would unblock with no wait.
  private func change(from before: BlockedItems, to next: BlockedItems) throws {
    if writes(next) { return }
    guard !before.isEmpty else {
      store.clearAllSettings()
      guard holds(.nothing) else { throw FilterFailure.notCleared }
      throw FilterFailure.notApplied
    }
    guard writes(before) else { throw FilterFailure.notRestored }
    throw FilterFailure.notApplied
  }

  private func writes(_ items: BlockedItems) -> Bool {
    do {
      try store.write(items)
    } catch {
      return false
    }
    return holds(items)
  }

  private func holds(_ items: BlockedItems) -> Bool {
    (try? store.read()) == items
  }
}
