import ExpoModulesCore

// The iPhone filter for JavaScript. The rules are in ScreenTimeFilter.swift, which knows nothing of
// Expo. Each failure rejects with a code of FilterFailure.
public class FlustFilterModule: Module {
  private let filter = ScreenTimeFilter(
    authorization: SystemAuthorization(), store: SystemFilterStore())

  public func definition() -> ModuleDefinition {
    let filter = self.filter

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
  }

  private static func coded<T>(_ work: () async throws -> T) async throws -> T {
    do {
      return try await work()
    } catch let failure as FilterFailure {
      throw Exception(
        name: "FilterFailure", description: "The Screen Time filter failed: \(failure.rawValue)",
        code: failure.rawValue)
    }
  }
}
