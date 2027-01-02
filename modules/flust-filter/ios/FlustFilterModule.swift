import ExpoModulesCore

// The iPhone filter, the blocked apps and the kept apps for JavaScript. The rules are in
// ScreenTimeFilter.swift, AppBlocks.swift and KeptApps.swift, which know nothing of Expo. Each
// failure rejects with a code of FilterFailure.
public class FlustFilterModule: Module {
  private let filter = ScreenTimeFilter(
    authorization: SystemAuthorization(), store: SystemFilterStore())
  private let blocks = AppBlocks(authorization: SystemAuthorization(), store: SystemBlockStore())
  private let keptApps = KeptApps(
    authorization: SystemAuthorization(), store: SystemKeptAppsStore())
  private let picker = AppPicker()

  public func definition() -> ModuleDefinition {
    let filter = self.filter
    let blocks = self.blocks
    let keptApps = self.keptApps
    let picker = self.picker

    Name("FlustFilter")

    // The authorization and what the store holds. Shows nothing.
    AsyncFunction("getState") { () async throws -> [String: String] in
      let authorization = await filter.authorizationStatus()
      let policy = await filter.heldPolicy()
      return ["authorization": authorization.rawValue, "policy": policy.rawValue]
    }

    // The system's dialog, only after a tap. Resolves to the authorization that follows.
    AsyncFunction("requestAuthorization") { () async throws -> String in
      try await Self.coded { try await filter.requestAuthorization().rawValue }
    }

    AsyncFunction("turnOn") { () async throws in
      try await Self.coded { try await filter.turnOn() }
    }

    AsyncFunction("turnOff") { () async throws in
      try await Self.coded { try await filter.turnOff() }
    }

    // The authorization and what is blocked, as lists of opaque values. Shows nothing.
    AsyncFunction("getBlocks") { () async throws -> [String: Any] in
      let authorization = await blocks.authorizationStatus()
      let held = try await Self.coded { try await blocks.held().lists }
      var answer: [String: Any] = held
      answer["authorization"] = authorization.rawValue
      return answer
    }

    // Apple's picker, only after a tap. Resolves to all that is chosen, or to null when the person
    // cancels or flust closes it, and changes nothing.
    AsyncFunction("pickBlocks") {
      [weak self] (items: [String: [String]], words: [String: String]) async throws
        -> [String: [String]]? in
      try await Self.coded {
        let chosen = try await picker.choose(
          from: BlockedItems(items), words: PickerWords(words),
          over: { self?.appContext?.utilities?.currentViewController() })
        return chosen?.lists
      }
    }

    // Called when flust locks.
    AsyncFunction("closePicker") { () async in
      await picker.close()
    }

    AsyncFunction("addBlocks") { (items: [String: [String]]) async throws in
      try await Self.coded { try await blocks.add(BlockedItems(items)) }
    }

    AsyncFunction("removeBlocks") { (items: [String: [String]]) async throws in
      try await Self.coded { try await blocks.remove(BlockedItems(items)) }
    }

    AsyncFunction("clearBlocks") { () async throws in
      try await Self.coded { try await blocks.clear() }
    }

    // The authorization and whether apps are kept from being deleted, in the same words as the
    // filter. Shows nothing.
    AsyncFunction("getKeptApps") { () async throws -> [String: String] in
      let authorization = await keptApps.authorizationStatus()
      let policy = await keptApps.held()
      return ["authorization": authorization.rawValue, "policy": policy.rawValue]
    }

    AsyncFunction("keepApps") { () async throws in
      try await Self.coded { try await keptApps.turnOn() }
    }

    AsyncFunction("releaseApps") { () async throws in
      try await Self.coded { try await keptApps.turnOff() }
    }
  }

  private static func coded<T>(_ work: () async throws -> T) async throws -> T {
    do {
      return try await work()
    } catch let failure as FilterFailure {
      throw Exception(
        name: "FilterFailure", description: "Screen Time failed: \(failure.rawValue)",
        code: failure.rawValue)
    }
  }
}
