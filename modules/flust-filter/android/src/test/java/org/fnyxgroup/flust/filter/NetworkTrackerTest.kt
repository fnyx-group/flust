package org.fnyxgroup.flust.filter

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NetworkTrackerTest {
  private val changes = mutableListOf<Set<Long>>()
  private var usable = 0

  private fun tracker(vararg initial: Pair<Long, Boolean>) =
    NetworkTracker(mapOf(*initial), { changes += it }, { usable++ })

  @Test
  fun reportsEachNetworkThatComesAndGoes() {
    val tracker = tracker(1L to true)
    tracker.available(2L)
    tracker.lost(1L)
    assertEquals(listOf(setOf(1L, 2L), setOf(2L)), changes)
  }

  @Test
  fun saysThatThePhoneIsOfflineWithoutAnyNetwork() {
    val tracker = tracker(1L to true)
    assertFalse(tracker.offline)
    tracker.lost(1L)
    assertTrue(tracker.offline)
    tracker.available(2L)
    assertFalse(tracker.offline)
  }

  // Signed in on the page of a Wi-Fi, or a mobile signal that is back.
  @Test
  fun tellsWhenANetworkThatWasThereWorksAgain() {
    val tracker = tracker(1L to false)
    tracker.works(1L, true)
    assertEquals(1, usable)
    tracker.works(1L, false)
    tracker.works(1L, true)
    assertEquals(2, usable)
    assertTrue(changes.isEmpty())
  }

  // Android repeats what it said each time the strength of the signal moves, and says it once right
  // after a network came, which is already a change.
  @Test
  fun leavesTheRestAlone() {
    val tracker = tracker(1L to true)
    repeat(3) { tracker.works(1L, true) }
    tracker.available(2L)
    tracker.works(2L, true)
    tracker.works(9L, true)
    tracker.available(1L)
    tracker.works(1L, true)
    assertEquals(0, usable)
  }

  // With a Wi-Fi, Android keeps the mobile network up in the background and does not say when it goes:
  // in airplane mode, flust then believed that the phone had a network.
  @Test
  fun leavesOutTheNetworksThatAndroidNeverReports() {
    val wifi = NetworkFacts(internet = true, vpn = false, foreground = true, validated = true, suspended = false)
    val initial = NetworkTracker.initial(
      listOf(
        1L to wifi,
        2L to wifi.copy(foreground = false),
        3L to wifi.copy(vpn = true),
        4L to wifi.copy(internet = false),
        5L to wifi.copy(validated = false),
        6L to wifi.copy(suspended = true),
      ),
    )
    assertEquals(mapOf(1L to true, 5L to false, 6L to false), initial)

    val tracker = NetworkTracker(initial, {}, {})
    listOf(1L, 5L, 6L).forEach(tracker::lost)
    assertTrue(tracker.offline)
  }

  @Test
  fun saysWhyNoResolverAnswers() {
    assertEquals(null, ResolverSilence.of(silent = false, offline = true))
    assertEquals("no-answer", ResolverSilence.of(silent = true, offline = false)?.code)
    assertEquals("offline", ResolverSilence.of(silent = true, offline = true)?.code)
  }
}
