package org.fnyxgroup.flust.filter

import org.junit.Assert.assertEquals
import org.junit.Test

class RestartDecisionTest {
  private val on = ConfigRead(FilterConfig(enabled = true), failed = false)
  private val off = ConfigRead(FilterConfig(enabled = false), failed = false)
  private val failed = ConfigRead(FilterConfig(), failed = true)

  private val free = VpnPlace(consents = { true }, activeNetwork = { null }, prepare = { true })
  private val refused = VpnPlace(consents = { false }, activeNetwork = { null }, prepare = { false })

  @Test
  fun startsAFilterLeftOnWithConsentAndNoTunnel() {
    assertEquals(RestartDecision.START, RestartDecision.of(on, running = false, free))
  }

  @Test
  fun leavesAFilterTheyTurnedOffAlone() {
    assertEquals(RestartDecision.OFF, RestartDecision.of(off, running = false, free))
  }

  // Without consent, a start would only fail: flust asks again when it opens.
  @Test
  fun waitsForTheAppWhenConsentIsGone() {
    assertEquals(RestartDecision.NO_CONSENT, RestartDecision.of(on, running = false, refused))
  }

  @Test
  fun leavesARunningTunnelAlone() {
    assertEquals(RestartDecision.RUNNING, RestartDecision.of(on, running = true, free))
  }

  // It read as a filter turned off.
  @Test
  fun waitsForTheNextCheckWhenTheSettingsCannotBeRead() {
    assertEquals(RestartDecision.UNREADABLE, RestartDecision.of(failed, running = false, free))
    assertEquals(RestartDecision.RUNNING, RestartDecision.of(failed, running = true, free))
  }
}
