package org.fnyxgroup.flust.privacy

import org.fnyxgroup.flust.privacy.LauncherIdentity.Companion.STATE_DEFAULT
import org.fnyxgroup.flust.privacy.LauncherIdentity.Companion.STATE_DISABLED
import org.fnyxgroup.flust.privacy.LauncherIdentity.Companion.STATE_ENABLED
import org.fnyxgroup.flust.privacy.LauncherIdentity.DEFAULT
import org.fnyxgroup.flust.privacy.LauncherIdentity.DISCREET
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LauncherIdentityTest {
  @Test
  fun enablesTheNewEntryBeforeDisablingTheOther() {
    assertEquals(listOf(DISCREET to true, DEFAULT to false), LauncherIdentity.steps(DISCREET))
    assertEquals(listOf(DEFAULT to true, DISCREET to false), LauncherIdentity.steps(DEFAULT))
  }

  @Test
  fun readsTheManifestDefaultsUntilAnEntryIsSwitched() {
    assertEquals(DEFAULT, LauncherIdentity.current { STATE_DEFAULT })
  }

  @Test
  fun readsTheDiscreetIdentityOnceItsEntryIsOn() {
    val states = mapOf(DEFAULT to STATE_DISABLED, DISCREET to STATE_ENABLED)

    assertEquals(DISCREET, LauncherIdentity.current { states.getValue(it) })
  }

  @Test
  fun readsTheDefaultIdentityOnceTheDiscreetEntryIsOff() {
    val states = mapOf(DEFAULT to STATE_ENABLED, DISCREET to STATE_DISABLED)

    assertEquals(DEFAULT, LauncherIdentity.current { states.getValue(it) })
  }

  @Test
  fun keepsTheLastAskedIdentityWhenASwitchStoppedHalfway() {
    assertEquals(DISCREET, LauncherIdentity.current { STATE_ENABLED })
  }

  @Test
  fun readsOnlyTheKnownWireNames() {
    assertEquals(DEFAULT, LauncherIdentity.of("default"))
    assertEquals(DISCREET, LauncherIdentity.of("discreet"))
    assertNull(LauncherIdentity.of("Discreet"))
  }
}
