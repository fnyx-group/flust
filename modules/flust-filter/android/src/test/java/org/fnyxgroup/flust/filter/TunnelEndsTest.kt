package org.fnyxgroup.flust.filter

import org.junit.Assert.assertEquals
import org.junit.Test

class TunnelEndsTest {
  private val ends = TunnelEnds()
  private val delays = mutableListOf<Long>()
  private val reasons = mutableListOf<StopReason>()
  private var canceled = 0

  private fun fail(now: Long) = ends.failed(now) { delays += it }

  private fun revoke(running: Boolean) = ends.revoked(running, { canceled++ }, { reasons += it })

  @Test
  fun asksForTheRestartJobEachTimeAndLaterWhenItJustDid() {
    fail(now = 1_000)
    fail(now = 5_000)
    fail(now = 500_000)
    assertEquals(listOf(3_000L, 60_000L, 3_000L), delays)
  }

  // Another VPN takes the place: the tunnel ends, then Android says why. The filter came back over it.
  @Test
  fun cancelsTheRestartOfATunnelThatAndroidTookBack() {
    fail(now = 1_000)
    revoke(running = false)
    assertEquals(1, canceled)
    assertEquals(listOf(StopReason.REVOKED), reasons)
  }

  // The service records the reason itself as it closes the tunnel.
  @Test
  fun leavesTheReasonOfARunningTunnelToItsClose() {
    revoke(running = true)
    assertEquals(1, canceled)
    assertEquals(emptyList<StopReason>(), reasons)
  }
}
