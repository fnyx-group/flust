package org.fnyxgroup.flust.filter

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class RequestedStartTest {
  private val folder = Files.createTempDirectory("filter-requested").toFile()
  private val file = File(folder, "filter-config")
  private val seal = TestSeal()
  private val moderate = FilterConfig(enabled = false, notification = NotificationText.of("Background service", "Running"))

  @After
  fun removeFolder() {
    folder.deleteRecursively()
  }

  private fun stored(config: FilterConfig): FilterSettingsFile {
    FilterSettingsFile(file, seal).update { config }
    return FilterSettingsFile(file, seal)
  }

  @Test
  fun turnsOnTheSettingsItCanRead() {
    val requested = RequestedStart(stored(moderate))

    assertEquals(moderate.copy(enabled = true), requested.start())
    assertFalse(requested.retries)
    assertTrue(FilterSettingsFile(file, seal).read().config.enabled)
  }

  // It ran with the moderate level, whatever the person had chosen.
  @Test
  fun runsWithTheStrongestSettingsUntilItCanReadThem() {
    val requested = RequestedStart(stored(moderate))
    val before = file.readBytes()
    seal.broken = true

    assertEquals(FilterConfig.STRONGEST, requested.start())
    assertTrue(requested.retries)
    assertNull(requested.again())
    assertTrue(requested.retries)
    assertArrayEquals(before, file.readBytes())

    seal.broken = false
    assertEquals(moderate.copy(enabled = true), requested.again())
    assertFalse(requested.retries)
    assertTrue(FilterSettingsFile(file, seal).read().config.enabled)
  }

  @Test
  fun doesNotReadLostSettingsAgain() {
    val store = stored(moderate)
    file.writeBytes(ByteArray(64))
    val requested = RequestedStart(store)

    assertEquals(FilterConfig.STRONGEST, requested.start())
    assertFalse(requested.retries)
    assertNull(requested.again())
    assertFalse(requested.retries)
    assertArrayEquals(ByteArray(64), file.readBytes())
  }

  @Test
  fun savesTheChoiceLaterWhenItCannotBeSavedNow() {
    val store = stored(moderate)
    store.read()
    val requested = RequestedStart(store)
    seal.broken = true

    assertEquals(moderate.copy(enabled = true), requested.start())
    assertTrue(requested.retries)
    seal.broken = false
    assertEquals(moderate.copy(enabled = true), requested.again())
    assertFalse(requested.retries)
    assertTrue(FilterSettingsFile(file, seal).read().config.enabled)
  }

  // The stop comes a moment after the setting: a retry in between saved on again.
  @Test
  fun leavesAFilterTurnedOffSinceOff() {
    val store = stored(moderate.copy(enabled = true))
    val requested = RequestedStart(store)
    seal.broken = true
    requested.start()
    seal.broken = false

    store.turnOffAndStop { assertNull(requested.again()) }
    assertFalse(requested.retries)
    assertFalse(FilterSettingsFile(file, seal).read().config.enabled)

    // Asked for again later, by always-on: it runs, and saving it is tried until it works.
    seal.broken = true
    assertTrue(requested.start().enabled)
    assertTrue(requested.retries)
    assertNotNull(requested.again())
    assertTrue(requested.retries)
    seal.broken = false
    assertTrue(requested.again()?.enabled == true)
    assertFalse(requested.retries)
    assertTrue(FilterSettingsFile(file, seal).read().config.enabled)
  }

  // Nothing could be saved, and the file still said on: a retry before the stop saved on again.
  @Test
  fun leavesAFilterTurnedOffWithoutItsSettingsOff() {
    val store = stored(moderate.copy(enabled = true))
    val requested = RequestedStart(store)
    seal.broken = true
    requested.start()

    assertTrue(store.askToTurnOff(running = true) {})
    assertNull(requested.again())
    seal.broken = false
    assertNull(requested.again())
    assertFalse(requested.retries)
    assertFalse(FilterSettingsFile(file, seal).read().config.enabled)
  }

  // The file says off, and always-on or the person asked for the filter: the screen may read it first.
  @Test
  fun keepsAFilterThatRunsOnWhenTheScreenReadsFirst() {
    val store = stored(moderate)
    val requested = RequestedStart(store)
    seal.broken = true
    val tunnel = requested.start()
    seal.broken = false

    assertEquals(true, store.read().known(tunnel, store.turnedOff).enabled)
    assertTrue(requested.again()?.enabled == true)
    assertEquals(true, store.read().known(tunnel, store.turnedOff).enabled)

    // Turned off before that retry, it stays off.
    val other = stored(moderate)
    seal.broken = true
    val again = RequestedStart(other)
    again.start()
    seal.broken = false
    other.askToTurnOff(running = true) { assertNull(again.again()) }
    assertEquals(false, other.read().known(tunnel, other.turnedOff).enabled)
    assertFalse(FilterSettingsFile(file, seal).read().config.enabled)
  }

  @Test
  fun startsAgainAfterAnOffThatWasNotSaved() {
    val store = stored(moderate.copy(enabled = true))
    val requested = RequestedStart(store)
    seal.broken = true
    requested.start()
    store.askToTurnOff(running = true) {}

    assertEquals(FilterConfig.STRONGEST, requested.start())
    seal.broken = false
    assertTrue(store.read().config.enabled)
    assertTrue(requested.again()?.enabled == true)
  }

  // The screen said that the filter could not start while a slow phone was still starting it.
  @Test
  fun waitsLongerForAStartUnderWay() {
    val received = RequestedStart.RECEIVED_MILLIS
    assertTrue(RequestedStart.mayStillRun(received - 1, running = false, starting = false))
    assertFalse(RequestedStart.mayStillRun(received, running = false, starting = false))
    assertTrue(RequestedStart.mayStillRun(received, running = false, starting = true))
    assertFalse(RequestedStart.mayStillRun(RequestedStart.LONGEST_MILLIS, running = false, starting = true))
    assertFalse(RequestedStart.mayStillRun(0, running = true, starting = true))
  }
}
