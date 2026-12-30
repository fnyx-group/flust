package org.fnyxgroup.flust.privacy

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class IconTapTest {
  private val tap = IconTap()

  @Test
  fun `a tap is taken once, with its time`() {
    assertTrue(tap.arrive("secret", "secret", now = 5_000.0))
    assertTrue(tap.waiting)
    assertEquals(5_000.0, tap.take()!!, 0.0)
    assertFalse(tap.waiting)
    assertNull(tap.take())
  }

  @Test
  fun `flust opened from its icon, or by another app, is no tap`() {
    assertFalse(tap.arrive(null, "secret", now = 5_000.0))
    assertFalse(tap.arrive("guess", "secret", now = 5_000.0))
    assertFalse(tap.arrive("", "secret", now = 5_000.0))
    assertNull(tap.take())
  }

  @Test
  fun `nothing is a tap while the phone has no action`() {
    assertFalse(tap.arrive("secret", null, now = 5_000.0))
    assertFalse(tap.arrive(null, null, now = 5_000.0))
    assertNull(tap.take())
  }

  @Test
  fun `the last of two taps counts, and one that is refused changes nothing`() {
    tap.arrive("first", "first", now = 5_000.0)
    tap.arrive("second", "second", now = 6_000.0)
    tap.arrive("first", "third", now = 7_000.0)
    assertEquals(6_000.0, tap.take()!!, 0.0)
  }

  @Test
  fun `a new activity forgets a tap that waited in the one before`() {
    tap.arrive("secret", "secret", now = 5_000.0)
    tap.forget()
    assertNull(tap.take())
  }
}
