import Foundation

// CLOCK_MONOTONIC_RAW keeps counting while the phone sleeps, unlike the uptime clock behind
// performance.now(), and changing the date and time does not move it. The lock's wait reads it.
enum ElapsedClock {
  static func milliseconds() -> Double {
    Double(clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)) / 1_000_000
  }
}
