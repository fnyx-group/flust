// What the person chose to block, as Apple's opaque values written as text (SystemBlocks.swift).
// flust compares and counts them, and never knows what they stand for
// (docs/decisions/0071-block-apps-on-iphone.md).
struct BlockedItems: Equatable {
  // Apple documents 50 apps, 50 categories and 50 sites at once.
  static let maxOfEach = 50
  static let nothing = BlockedItems()

  var apps: Set<String> = []
  var categories: Set<String> = []
  var sites: Set<String> = []

  var isEmpty: Bool { self == .nothing }

  var fits: Bool {
    [apps, categories, sites].allSatisfy { $0.count <= Self.maxOfEach }
  }

  func union(_ more: BlockedItems) -> BlockedItems {
    BlockedItems(
      apps: apps.union(more.apps), categories: categories.union(more.categories),
      sites: sites.union(more.sites))
  }

  func subtracting(_ gone: BlockedItems) -> BlockedItems {
    BlockedItems(
      apps: apps.subtracting(gone.apps), categories: categories.subtracting(gone.categories),
      sites: sites.subtracting(gone.sites))
  }
}

// By the names JavaScript reads.
extension BlockedItems {
  init(_ lists: [String: [String]]) {
    self.init(
      apps: Set(lists["apps"] ?? []), categories: Set(lists["categories"] ?? []),
      sites: Set(lists["sites"] ?? []))
  }

  var lists: [String: [String]] {
    ["apps": apps.sorted(), "categories": categories.sorted(), "sites": sites.sorted()]
  }
}
