package expo.modules.securestore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.InputStream
import java.io.OutputStream
import java.security.Key
import java.security.KeyStore
import java.security.KeyStoreException
import java.security.KeyStoreSpi
import java.security.UnrecoverableKeyException
import java.security.cert.Certificate
import java.util.Collections
import java.util.Date
import java.util.Enumeration
import javax.crypto.spec.SecretKeySpec

private const val ALIAS = "AES/GCM/NoPadding:key_v1:keystoreUnauthenticated"

/** The Keystore service, which outlives the connections that the app opens to it. */
private class Service {
  val keys = mutableMapOf<String, Key>()

  /** Entries that are there, but that the Keystore cannot read. */
  val broken = mutableSetOf<String>()
  var failing = false
  var restarts = 0

  fun hold(alias: String) {
    keys[alias] = SecretKeySpec(ByteArray(32), "AES")
  }
}

/**
 * What both Android implementations share. A failure reads as a missing alias in containsAlias, as in
 * AndroidKeyStoreSpi of every version from Android 7 to 17.
 */
private abstract class FakeSpi(protected val service: Service) : KeyStoreSpi() {
  abstract fun fails(): Boolean

  override fun engineContainsAlias(alias: String) = !fails() && alias in service.keys

  override fun engineDeleteEntry(alias: String) {
    if (fails()) throw KeyStoreException("Failed to delete entry: $alias")
    service.keys.remove(alias)
  }

  override fun engineLoad(stream: InputStream?, password: CharArray?) = Unit

  override fun engineLoad(param: KeyStore.LoadStoreParameter?) = Unit

  override fun engineGetCertificateChain(alias: String): Array<Certificate>? = null

  override fun engineGetCertificate(alias: String): Certificate? = null

  override fun engineGetCreationDate(alias: String): Date? = null

  override fun engineSetKeyEntry(alias: String, key: Key, password: CharArray?, chain: Array<Certificate>?) = Unit

  override fun engineSetKeyEntry(alias: String, key: ByteArray, chain: Array<Certificate>?) = Unit

  override fun engineSetCertificateEntry(alias: String, cert: Certificate) = Unit

  override fun engineAliases(): Enumeration<String> = Collections.enumeration(service.keys.keys)

  override fun engineSize() = service.keys.size

  override fun engineIsKeyEntry(alias: String) = engineContainsAlias(alias)

  override fun engineIsCertificateEntry(alias: String) = false

  override fun engineGetCertificateAlias(cert: Certificate): String? = null

  override fun engineStore(stream: OutputStream?, password: CharArray?) = Unit
}

/** Android 12 and later: getKey returns null for a missing key only. */
private class Keystore2Spi(service: Service) : FakeSpi(service) {
  override fun fails() = service.failing

  override fun engineContainsAlias(alias: String) = alias !in service.broken && super.engineContainsAlias(alias)

  override fun engineGetKey(alias: String, password: CharArray?): Key? {
    if (fails() || alias in service.broken) throw UnrecoverableKeyException("Failed to obtain information about key")
    return service.keys[alias]
  }
}

/**
 * Android 7 to 11: getKey first asks whether the key exists, and a failure there reads as a missing
 * key. A connection opened before the service restarted stays dead until the next load.
 */
private class LegacySpi(service: Service) : FakeSpi(service) {
  private var openedAt = service.restarts

  override fun fails() = service.failing || openedAt != service.restarts

  override fun engineLoad(param: KeyStore.LoadStoreParameter?) {
    openedAt = service.restarts
  }

  override fun engineGetKey(alias: String, password: CharArray?): Key? {
    if (!engineContainsAlias(alias)) return null
    if (alias in service.broken) throw UnrecoverableKeyException("Failed to obtain information about key")
    return service.keys[alias]
  }
}

private class FakeKeyStore(spi: KeyStoreSpi) : KeyStore(spi, null, "fake")

private fun opened(spi: KeyStoreSpi): KeyStore = FakeKeyStore(spi).apply { load(null) }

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
