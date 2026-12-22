import FamilyControls
import ManagedSettings

// Screen Time as the system gives it. Nothing here runs before a call needs it, so launching flust
// neither reads the authorization nor opens the store.

final class SystemAuthorization: ScreenTimeAuthorization {
  @MainActor func status() -> FilterAuthorization {
    FilterAuthorization(AuthorizationCenter.shared.authorizationStatus)
  }

  // The owner of the phone authorizes flust, not a parent.
  @MainActor func requestIndividual() async throws {
    try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
  }
}

final class SystemFilterStore: FilterStore {
  private lazy var store = ManagedSettingsStore()

  var blockedByFilter: WebContentSettings.FilterPolicy? {
    get { store.webContent.blockedByFilter }
    set { store.webContent.blockedByFilter = newValue }
  }

  func clearAllSettings() {
    store.clearAllSettings()
  }

  func name(of domain: WebDomain) -> String? {
    domain.domain
  }
}

extension FilterAuthorization {
  init(_ status: AuthorizationStatus) {
    switch status {
    case .notDetermined: self = .notDetermined
    case .denied: self = .denied
    case .approved: self = .approved
    default: self = .unknown
    }
  }
}

extension FilterFailure {
  // What the system answers to a request. Anything it does not document, such as the error of a
  // build signed without the entitlement, reads as unavailable.
  init(_ error: Error) {
    guard let error = error as? FamilyControlsError else {
      self = .unavailable
      return
    }
    switch error {
    case .authorizationCanceled: self = .canceled
    case .authenticationMethodUnavailable: self = .noPasscode
    case .invalidAccountType: self = .noAccount
    case .networkError: self = .offline
    case .restricted: self = .restricted
    case .authorizationConflict: self = .conflict
    default: self = .unavailable
    }
  }
}
