import XCTest

@testable import FlustPrivacy

// The clock of the lock's wait. A simulator runs on the Mac's clock, never sleeps on its own, and
// its date cannot be changed from a test: that the clock counts the phone's sleep and ignores the
// date and time settings is checked on an iPhone (docs/development/manual-checklist.md#ios, item 5).
final class ElapsedClockTests: XCTestCase {
  func testCountsMillisecondsOfRealTime() {
    let start = ElapsedClock.milliseconds()
    Thread.sleep(forTimeInterval: 0.2)
    let elapsed = ElapsedClock.milliseconds() - start

    XCTAssertGreaterThanOrEqual(elapsed, 200)
    XCTAssertLessThan(elapsed, 10_000)
  }

  func testNeverGoesBack() {
    var last = ElapsedClock.milliseconds()
    var backwards = 0
    for _ in 0..<100_000 {
      let now = ElapsedClock.milliseconds()
      if now < last { backwards += 1 }
      last = now
    }

    XCTAssertEqual(backwards, 0)
  }

  // The uptime clock stops while the system sleeps; this one does not, so it is never behind.
  func testIsNeverBehindTheUptimeClock() {
    let uptime = ProcessInfo.processInfo.systemUptime * 1000

    XCTAssertGreaterThanOrEqual(ElapsedClock.milliseconds(), uptime - 1)
  }
}
