package org.fnyxgroup.flust.reminders

import org.junit.Assert.assertEquals
import org.junit.Test

class PermissionAnswerTest {
  private fun answer(granted: Boolean, canAskAgain: Boolean, neverAsked: Boolean) =
    mapOf("granted" to granted, "canAskAgain" to canAskAgain, "neverAsked" to neverAsked)

  @Test
  fun tellsAPhoneThatWasNeverAskedFromARefusal() {
    assertEquals(answer(false, true, true), permissionAnswer(granted = false, canAskAgain = true, neverAsked = true))
    assertEquals(answer(false, true, false), permissionAnswer(granted = false, canAskAgain = true, neverAsked = false))
    assertEquals(answer(false, false, false), permissionAnswer(granted = false, canAskAgain = false, neverAsked = true))
  }

  @Test
  fun hasNothingToAskOnceGranted() {
    assertEquals(answer(true, false, false), permissionAnswer(granted = true, canAskAgain = true, neverAsked = true))
  }
}
