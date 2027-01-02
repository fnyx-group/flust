import ManagedSettings

extension ManagedSettingsStore.Name {
  // Never changed: what an earlier version set would stay in a store flust no longer opens.
  static let keptApps = Self("kept-apps")
}

// The store of the kept apps as the system gives it.
final class SystemKeptAppsStore: KeptAppsStore {
  // Opened by the first reading, which follows each launch.
  private lazy var store = ManagedSettingsStore(named: .keptApps)

  var denyAppRemoval: Bool? {
    get { store.application.denyAppRemoval }
    set { store.application.denyAppRemoval = newValue }
  }

  func clearAllSettings() {
    store.clearAllSettings()
  }
}
