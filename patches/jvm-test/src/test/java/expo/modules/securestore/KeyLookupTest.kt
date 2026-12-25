package expo.modules.securestore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.Key
import java.security.KeyStoreException
import java.security.UnrecoverableKeyException

class KeyLookupTest {
  private val service = Service()
  private val current = opened(Keystore2Spi(service))
  private val legacy = opened(LegacySpi(service))

  private fun currentHasKey(alias: String, itemsStored: Boolean = true) = hasKey(current, alias, itemsStored, nullMeansMissing = true)

  private fun legacyHasKey(alias: String, itemsStored: Boolean = true) = hasKey(legacy, alias, itemsStored, nullMeansMissing = false)

  @Test
  fun `finds a key`() {
    service.hold(ALIAS)
    assertTrue(currentHasKey(ALIAS))
    assertTrue(legacyHasKey(ALIAS))
  }

  @Test
  fun `says that a key is missing when the Keystore answers`() {
    service.hold("another")
    assertFalse(currentHasKey(ALIAS))
    assertFalse(legacyHasKey(ALIAS))
  }

  @Test
  fun `throws when the Keystore fails, where containsAlias says that the key is missing`() {
    service.hold(ALIAS)
    service.failing = true
    assertFalse(current.containsAlias(ALIAS))
    assertFalse(legacy.containsAlias(ALIAS))
    assertThrows(UnrecoverableKeyException::class.java) { currentHasKey(ALIAS) }
    assertThrows(KeyStoreException::class.java) { legacyHasKey(ALIAS) }
  }

  @Test
  fun `finds the key again once the Keystore answers`() {
    service.hold(ALIAS)
    service.failing = true
    assertThrows(UnrecoverableKeyException::class.java) { currentHasKey(ALIAS) }
    assertThrows(KeyStoreException::class.java) { legacyHasKey(ALIAS) }
    service.failing = false
    assertTrue(currentHasKey(ALIAS))
    assertTrue(legacyHasKey(ALIAS))
  }

  @Test
  fun `opens a new connection after a restart of the Keystore`() {
    service.hold(ALIAS)
    service.restarts++
    assertFalse(legacy.containsAlias(ALIAS))
    assertTrue(legacyHasKey(ALIAS))
  }

  @Test
  fun `finds the key when the Keystore fails for the first look only`() {
    service.hold(ALIAS)
    val flaky =
      opened(
        object : FakeSpi(service) {
          var looks = 0

          override fun fails() = false

          override fun engineGetKey(alias: String, password: CharArray?): Key? = if (looks++ == 0) null else service.keys[alias]
        },
      )
    assertTrue(hasKey(flaky, ALIAS, itemsStored = true, nullMeansMissing = false))
  }

  @Test
  fun `deletes no key`() {
    service.hold(ALIAS)
    service.hold("another")
    legacyHasKey(ALIAS)
    legacyHasKey("missing")
    currentHasKey("missing")
    assertEquals(setOf(ALIAS, "another"), service.keys.keys)
  }

  @Test
  fun `throws for an entry that cannot be read while an item is stored`() {
    service.hold(ALIAS)
    service.broken += ALIAS
    assertThrows(UnrecoverableKeyException::class.java) { currentHasKey(ALIAS) }
    assertThrows(UnrecoverableKeyException::class.java) { legacyHasKey(ALIAS) }
  }

  @Test
  fun `with nothing stored, an entry that cannot be read counts as missing from Android 12 only`() {
    service.hold(ALIAS)
    service.broken += ALIAS
    assertFalse(currentHasKey(ALIAS, itemsStored = false))
    assertTrue(legacyHasKey(ALIAS, itemsStored = false))
  }

  @Test
  fun `with nothing stored, a failure counts as a missing key`() {
    service.hold(ALIAS)
    service.failing = true
    assertFalse(currentHasKey(ALIAS, itemsStored = false))
    assertFalse(legacyHasKey(ALIAS, itemsStored = false))
  }

  @Test
  fun `with nothing stored, opens a new connection after a restart of the Keystore`() {
    service.hold(ALIAS)
    service.restarts++
    assertFalse(legacy.containsAlias(ALIAS))
    assertTrue(legacyHasKey(ALIAS, itemsStored = false))
    // The module then reads the entry through the same connection.
    assertTrue(legacy.containsAlias(ALIAS))
  }
}
