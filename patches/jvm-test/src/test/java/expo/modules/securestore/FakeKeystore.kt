package expo.modules.securestore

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
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec

internal const val ALIAS = "AES/GCM/NoPadding:key_v1:keystoreUnauthenticated"

/** The Keystore service, which outlives the connections that the app opens to it. */
internal class Service {
  val keys = mutableMapOf<String, Key>()

  /** Entries that are there, but that the Keystore cannot read. */
  val broken = mutableSetOf<String>()
  var failing = false
  var restarts = 0

  fun hold(alias: String) {
    keys[alias] = SecretKeySpec(ByteArray(32), "AES")
  }

  /** A new key replaces the one that has the same alias, whatever its state. */
  fun generate(alias: String): SecretKey {
    broken -= alias
    return KeyGenerator.getInstance("AES").apply { init(256) }.generateKey().also { keys[alias] = it }
  }
}

/**
 * What both Android implementations share. A failure reads as a missing alias in containsAlias, as in
 * AndroidKeyStoreSpi of every version from Android 7 to 17.
 */
internal abstract class FakeSpi(protected val service: Service) : KeyStoreSpi() {
  abstract fun fails(): Boolean

  override fun engineContainsAlias(alias: String) = !fails() && alias in service.keys

  override fun engineDeleteEntry(alias: String) {
    if (fails()) throw KeyStoreException("Failed to delete entry: $alias")
    service.keys.remove(alias)
  }

  override fun engineGetEntry(alias: String, protection: KeyStore.ProtectionParameter?): KeyStore.Entry? =
    if (engineContainsAlias(alias)) KeyStore.SecretKeyEntry(engineGetKey(alias, null) as SecretKey) else null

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
internal class Keystore2Spi(service: Service) : FakeSpi(service) {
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
internal class LegacySpi(service: Service) : FakeSpi(service) {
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

internal class FakeKeyStore(spi: KeyStoreSpi) : KeyStore(spi, null, "fake")

internal fun opened(spi: KeyStoreSpi): KeyStore = FakeKeyStore(spi).apply { load(null) }
