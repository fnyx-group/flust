import ManagedSettings

// The iPhone filter: Apple's adult filter with the names of FilterDomains.swift added, held by one
// Managed Settings store that the system applies whether flust runs or not
// (docs/decisions/0057-ios-content-filter.md). Screen Time itself is behind the two protocols
// below, so that these rules are tested on a simulator (Tests/ScreenTimeFilterTests.swift).

// The Screen Time authorization, by the names JavaScript reads. Apple documents that the status
// starts at notDetermined in each run of the app and is set by a request that succeeds: whether a
// new launch reads an authorization given earlier is to be checked on an iPhone.
enum FilterAuthorization: String {
  case notDetermined = "not-determined"
  case denied
  case approved
  // A status that flust never asks for, such as the access to the usage data of iOS 26.4.
  case unknown
}

// What the store holds, by the names JavaScript reads. The kept apps use the first two
// (KeptApps.swift).
enum HeldPolicy: String {
  case nothing = "none"
  // Apple's adult filter with exactly the names of this version.
  case current
  // Any other policy, such as the names of an earlier version.
  case other
}

// Why a call failed, for the filter, the blocked apps (AppBlocks.swift) and the kept apps
// (KeptApps.swift), by the codes JavaScript reads. None names a site or an app.
enum FilterFailure: String, Error {
  case canceled
  case noPasscode = "no-passcode"
  case noAccount = "no-account"
  case offline
  case restricted
  case conflict
  case unavailable
  case notAuthorized = "not-authorized"
  case badDomains = "bad-domains"
  case notApplied = "not-applied"
  case notCleared = "not-cleared"
  // Turning on failed, and the policy that was there before did not come back.
  case notRestored = "not-restored"
  // The filter was turned off while it was being turned on.
  case interrupted
  // More apps, categories or sites to block than Apple takes.
  case tooMany = "too-many"
}

protocol ScreenTimeAuthorization: AnyObject {
  // Apple asks to read the status on the main queue only.
  @MainActor func status() async -> FilterAuthorization
  // Shows the system's dialog when the person has not authorized flust yet.
  @MainActor func requestIndividual() async throws
}

protocol FilterStore: AnyObject {
  var blockedByFilter: WebContentSettings.FilterPolicy? { get set }
  func clearAllSettings()
  // The name of a domain, or nil when the system does not let flust read it.
  func name(of domain: WebDomain) -> String?
}

// An actor, so that a change of the store and the check that follows it are never mixed with
// another change.
actor ScreenTimeFilter {
  // Apple documents 50, and blocking was seen to stop without any error above 49.
  static let maxDomains = 45

  private let authorization: ScreenTimeAuthorization
  private let store: FilterStore
  private let domains: Set<String>
  // How many times the filter was turned off, for turnOn to see that it was during its wait.
  private var stops = 0

  init(
    authorization: ScreenTimeAuthorization, store: FilterStore,
    domains: [String] = FilterDomains.names
  ) {
    self.authorization = authorization
    self.store = store
    self.domains = Set(domains)
  }

  // Neither of these two asks for anything: they only read.
  func authorizationStatus() async -> FilterAuthorization {
    await authorization.status()
  }

  func heldPolicy() -> HeldPolicy {
    guard let policy = store.blockedByFilter else { return .nothing }
    switch policy {
    case .none:
      return .nothing
    case .auto(let blocked, let allowed):
      guard allowed.isEmpty, blocked.count == domains.count else { return .other }
      // Either is enough. Apple documents that an app reads nil for the name of a domain, and a
      // domain also carries a token, which would make it differ from the one written.
      let same = blocked == written || Set(blocked.compactMap(store.name(of:))) == domains
      return same ? .current : .other
    default:
      return .other
    }
  }

  private var written: Set<WebDomain> {
    Set(domains.map { WebDomain(domain: $0) })
  }

  // The only call that can show a dialog. The caller makes it after a tap, never at launch.
  func requestAuthorization() async throws -> FilterAuthorization {
    do {
      try await authorization.requestIndividual()
    } catch {
      throw FilterFailure(error)
    }
    return await authorization.status()
  }

  // Never asks for the authorization itself. Without it the system applies nothing, whatever the
  // store answers, so that is a failure too.
  func turnOn() async throws {
    guard (1...Self.maxDomains).contains(domains.count) else { throw FilterFailure.badDomains }
    let stopsBefore = stops
    let status = await authorization.status()
    // Another call can run during that wait. A filter turned off meanwhile, or erased with
    // everything, stays off.
    guard stops == stopsBefore else { throw FilterFailure.interrupted }
    guard status == .approved else { throw FilterFailure.notAuthorized }
    let heldBefore = heldPolicy()
    let before = store.blockedByFilter
    store.blockedByFilter = .auto(written)
    // The setter reports no error: only the store can tell.
    guard heldPolicy() == .current else {
      try undo(to: before, held: heldBefore)
      throw FilterFailure.notApplied
    }
  }

  // Takes back what turnOn wrote and reports as not applied. A policy that was there before comes
  // back, since clearing it would turn a filter off without its wait. It stays active even when flust
  // cannot tell what it is, so a failure does not mean that no filter runs: heldPolicy says.
  private func undo(to before: WebContentSettings.FilterPolicy?, held: HeldPolicy) throws {
    guard held == .nothing else {
      store.blockedByFilter = before
      // Compared as it was read, not through heldPolicy, which calls any other policy the same.
      guard store.blockedByFilter == before else { throw FilterFailure.notRestored }
      return
    }
    store.clearAllSettings()
    guard heldPolicy() == .nothing else { throw FilterFailure.notCleared }
  }

  // Clears the whole store, which holds nothing but the filter, whatever the authorization: it may
  // never have been asked, or have been removed in Settings since. Also what erasing everything
  // calls.
  func turnOff() throws {
    stops += 1
    store.clearAllSettings()
    guard heldPolicy() == .nothing else { throw FilterFailure.notCleared }
  }
}
