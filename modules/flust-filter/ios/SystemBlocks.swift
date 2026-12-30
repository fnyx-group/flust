import FamilyControls
import Foundation
import ManagedSettings

// The store of the blocked apps as the system gives it, with Apple's opaque values written as text
// for JavaScript, which keeps some of them while a request waits.

extension ManagedSettingsStore.Name {
  // Never changed: what an earlier version blocked would stay in a store flust no longer opens.
  static let blockedApps = Self("blocked-apps")
}

final class SystemBlockStore: BlockStore {
  // Opened by the first reading, which follows each launch.
  private lazy var store = ManagedSettingsStore(named: .blockedApps)

  // A category held for the apps alone, or for the sites alone, still blocks: it counts as held.
  func read() throws -> BlockedItems {
    let categories = Self.categories(of: store.shield.applicationCategories)
      .union(Self.categories(of: store.shield.webDomainCategories))
    return BlockedItems(
      apps: try OpaqueValue.texts(store.shield.applications ?? []),
      categories: try OpaqueValue.texts(categories),
      sites: try OpaqueValue.texts(store.shield.webDomains ?? []))
  }

  // Everything is read as Apple's values before anything is written. A category blocks its apps and
  // its sites.
  func write(_ items: BlockedItems) throws {
    let apps: Set<ApplicationToken> = try OpaqueValue.values(items.apps)
    let categories: Set<ActivityCategoryToken> = try OpaqueValue.values(items.categories)
    let sites: Set<WebDomainToken> = try OpaqueValue.values(items.sites)
    store.shield.applications = apps.isEmpty ? nil : apps
    store.shield.webDomains = sites.isEmpty ? nil : sites
    if categories.isEmpty {
      store.shield.applicationCategories = nil
      store.shield.webDomainCategories = nil
    } else {
      store.shield.applicationCategories = .specific(categories, except: Set<ApplicationToken>())
      store.shield.webDomainCategories = .specific(categories, except: Set<WebDomainToken>())
    }
    guard Self.categories(of: store.shield.applicationCategories) == categories,
      Self.categories(of: store.shield.webDomainCategories) == categories
    else { throw FilterFailure.notApplied }
  }

  func clearAllSettings() {
    store.clearAllSettings()
  }

  // flust writes no other policy.
  private static func categories<Activity>(
    of policy: ShieldSettings.ActivityCategoryPolicy<Activity>?
  ) -> Set<ActivityCategoryToken> {
    guard let policy, case .specific(let categories, _) = policy else { return [] }
    return categories
  }
}

// Apple makes its values codable and says nothing of their form. The keys are sorted, so that equal
// values give the same text.
enum OpaqueValue {
  // `known` holds the texts the picker was opened with: a value equal to one of theirs keeps it,
  // should Apple write it otherwise the second time.
  static func texts<Value: Codable>(
    _ values: Set<Value>, known: Set<String> = []
  ) throws -> Set<String> {
    let decoder = JSONDecoder()
    var kept: [Value: String] = [:]
    for text in known {
      if let value = try? decoder.decode(Value.self, from: Data(text.utf8)) { kept[value] = text }
    }
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    return Set(
      try values.map { value -> String in
        if let text = kept[value] { return text }
        return String(decoding: try encoder.encode(value), as: UTF8.self)
      })
  }

  static func values<Value: Decodable>(_ texts: Set<String>) throws -> Set<Value> {
    let decoder = JSONDecoder()
    return Set(try texts.map { try decoder.decode(Value.self, from: Data($0.utf8)) })
  }
}

// What the picker shows as chosen, and gives back.
extension BlockedItems {
  init(_ selection: FamilyActivitySelection, known: BlockedItems = .nothing) throws {
    self.init(
      apps: try OpaqueValue.texts(selection.applicationTokens, known: known.apps),
      categories: try OpaqueValue.texts(selection.categoryTokens, known: known.categories),
      sites: try OpaqueValue.texts(selection.webDomainTokens, known: known.sites))
  }

  func selection() throws -> FamilyActivitySelection {
    var selection = FamilyActivitySelection()
    selection.applicationTokens = try OpaqueValue.values(apps)
    selection.categoryTokens = try OpaqueValue.values(categories)
    selection.webDomainTokens = try OpaqueValue.values(sites)
    return selection
  }
}
