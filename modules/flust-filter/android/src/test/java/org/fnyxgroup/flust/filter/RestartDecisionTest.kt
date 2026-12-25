package org.fnyxgroup.flust.filter

import org.junit.Assert.assertEquals
import org.junit.Test

class RestartDecisionTest {
  private val on = ConfigRead(FilterConfig(enabled = true), failed = false)
  private val off = ConfigRead(FilterConfig(enabled = false), failed = false)
  private val failed = ConfigRead(FilterConfig(), failed = true)

  @Test
  fun startsAFilterLeftOnWithConsentAndNoTunnel() {
    assertEquals(RestartDecision.START, RestartDecision.of(read = on, consent = true, running = false))
  }

  @Test
  fun leavesAFilterTheyTurnedOffAlone() {
    assertEquals(RestartDecision.OFF, RestartDecision.of(read = off, consent = true, running = false))
  }

  // Without consent, a start would only fail: flust asks again when it opens.
  @Test
  fun waitsForTheAppWhenConsentIsGone() {
    assertEquals(RestartDecision.NO_CONSENT, RestartDecision.of(read = on, consent = false, running = false))
  }

  @Test
  fun leavesARunningTunnelAlone() {
    assertEquals(RestartDecision.RUNNING, RestartDecision.of(read = on, consent = true, running = true))
  }

  // It read as a filter turned off.
  @Test
  fun waitsForTheNextCheckWhenTheSettingsCannotBeRead() {
    assertEquals(RestartDecision.UNREADABLE, RestartDecision.of(read = failed, consent = true, running = false))
    assertEquals(RestartDecision.RUNNING, RestartDecision.of(read = failed, consent = true, running = true))
  }
}
