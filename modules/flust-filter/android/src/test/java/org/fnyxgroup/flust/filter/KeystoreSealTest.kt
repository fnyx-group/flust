package org.fnyxgroup.flust.filter

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized
import org.junit.runners.Parameterized.Parameters
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.nio.file.Files
import java.security.InvalidKeyException
import java.security.Key
import java.security.KeyStore
import java.security.KeyStoreException
import java.security.KeyStoreSpi
import java.security.ProviderException
import java.security.UnrecoverableKeyException
import java.security.cert.Certificate
import java.util.Collections
import java.util.Date
import java.util.Enumeration
import java.util.concurrent.TimeUnit
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec
import kotlin.concurrent.thread

private const val ALIAS = "settings"

// The Keystore service, which outlives the connections that the app opens to it.
private class Service {
  val keys = mutableMapOf<String, SecretKey>()
  var failing = false

  // The entry is there, and cannot be read.
  var broken = false

  // Calls to `getKey` that fail before the service answers again.
  var failingLooks = 0
  var restarts = 0
  var created = 0

  // Otherwise a passing failure is over by the time the Keystore is asked for a new key.
  var makesNoKey = false

  fun create(): SecretKey {
    if (makesNoKey) throw ProviderException("Keystore operation failed")
    created += 1
    broken = false
    failing = false
    return KeyGenerator.getInstance("AES").apply { init(256) }.generateKey().also { keys[ALIAS] = it }
  }
}

// A connection, as AndroidKeyStoreSpi of Android 7 to 11 and of Android 12 and later behave. A failure
// reads as a missing alias in `containsAlias`, and so in `getEntry`, on every version.
private class Connection(private val service: Service, private val keystore2: Boolean) : KeyStoreSpi() {
  private val openedAt = service.restarts

  // Keystore2 connects again by itself.
  private fun fails() = service.failing || (!keystore2 && openedAt != service.restarts)

  override fun engineGetKey(alias: String, password: CharArray?): Key? {
    val fails = fails() || service.failingLooks > 0
    if (service.failingLooks > 0) service.failingLooks -= 1
    if (fails && !keystore2) return null
    if (fails || (service.broken && alias in service.keys)) throw UnrecoverableKeyException("No information about the key")
    return service.keys[alias]
  }

  override fun engineContainsAlias(alias: String) = !fails() && alias in service.keys

  override fun engineDeleteEntry(alias: String) {
    if (fails()) throw KeyStoreException("Failed to delete entry: $alias")
    service.keys.remove(alias)
  }

  override fun engineLoad(stream: InputStream?, password: CharArray?) = Unit

  override fun engineLoad(param: KeyStore.LoadStoreParameter?) = Unit

  override fun engineIsKeyEntry(alias: String) = engineContainsAlias(alias)

  override fun engineIsCertificateEntry(alias: String) = false

  override fun engineAliases(): Enumeration<String> = Collections.enumeration(service.keys.keys)

  override fun engineSize() = service.keys.size

  override fun engineGetCertificateChain(alias: String): Array<Certificate>? = null

  override fun engineGetCertificate(alias: String): Certificate? = null

  override fun engineGetCertificateAlias(cert: Certificate): String? = null

  override fun engineGetCreationDate(alias: String): Date? = null

  override fun engineSetKeyEntry(alias: String, key: Key, password: CharArray?, chain: Array<Certificate>?) = Unit

  override fun engineSetKeyEntry(alias: String, key: ByteArray, chain: Array<Certificate>?) = Unit

  override fun engineSetCertificateEntry(alias: String, cert: Certificate) = Unit

  override fun engineStore(stream: OutputStream?, password: CharArray?) = Unit
}

// Found, then refused by the cipher.
private fun refusedKey(): SecretKey = SecretKeySpec(ByteArray(5), "AES")

// Android's KeyPermanentlyInvalidatedException, which the JDK does not have, is an InvalidKeyException.
private class InvalidatedException : InvalidKeyException("Key permanently invalidated")

private class InvalidatedKey : SecretKey {
  override fun getAlgorithm() = "AES"

  override fun getFormat() = "RAW"

  override fun getEncoded(): ByteArray = throw InvalidatedException()
}

private class FakeKeyStore(spi: KeyStoreSpi) : KeyStore(spi, null, "fake")

@RunWith(Parameterized::class)
class KeystoreSealTest(private val keystore2: Boolean) {
  companion object {
    @JvmStatic
    @Parameters(name = "keystore2={0}")
    fun generations() = listOf(true, false)
  }

  private val service = Service()

  // Runs once the connection is open, before the key is looked up.
  private var connected: () -> Unit = {}
  private val seal = KeystoreSeal(
    alias = ALIAS,
    nullMeansMissing = keystore2,
    connect = {
      val connection = Connection(service, keystore2)
      FakeKeyStore(connection).apply { load(null) }.also { connected() }
    },
    createKey = service::create,
  )

  private val folder = Files.createTempDirectory("keystore-seal").toFile()
  private val file = File(folder, "filter-config")
  private val strict = FilterConfig(enabled = true, youtube = YouTubeLevel.STRICT)
  private val words = checkNotNull(NotificationText.of("Background service", "Running in the background"))

  // As another process finds it: nothing is in memory.
  private fun settings() = FilterSettingsFile(file, seal)

  @After
  fun removeFolder() {
    folder.deleteRecursively()
  }

  @Test
  fun createsOneKeyAndKeepsIt() {
    settings().update { strict }
    settings().update { it.copy(enabled = false) }

    assertEquals(strict.copy(enabled = false), settings().read().config)
    assertEquals(1, service.created)
    assertEquals(setOf(ALIAS), service.keys.keys)
  }

  // The format of the files already on phones: the IV, then the text and its tag.
  @Test
  fun opensWhatAnEarlierVersionSealed() {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, service.create())
    file.writeBytes(cipher.iv + cipher.doFinal(strict.encode().toByteArray()))

    assertEquals(ConfigRead(strict, failed = false), settings().read())
    assertEquals(1, service.created)
  }

  // Reading made a new key, under which the file could never be opened again.
  @Test
  fun keepsTheKeyAndTheFileWhenTheKeystoreFails() {
    settings().update { strict }
    val key = service.keys[ALIAS]
    val before = file.readBytes()
    service.failing = true

    val failed = settings()
    assertEquals(ConfigRead(FilterConfig(), failed = true), failed.read())
    assertEquals(AskedStart.UNSAVED, failed.askToTurnOn(youtube = null, notification = null))
    assertThrows(Exception::class.java) { seal.seal(byteArrayOf(1)) }

    service.failing = false
    assertEquals(strict, failed.read().config)
    assertEquals(key, service.keys[ALIAS])
    assertArrayEquals(before, file.readBytes())
    assertEquals(1, service.created)
  }

  @Test
  fun failsTheWriteWithoutANewKeyWhenTheKeystoreCannotTell() {
    val settings = settings()
    settings.update { strict }
    val before = file.readBytes()
    service.failing = true

    assertThrows(Exception::class.java) { settings.update { it.copy(enabled = false) } }
    assertThrows(Exception::class.java) { settings.askToTurnOff(running = false) {} }
    assertThrows(Exception::class.java) { settings.askToTurnOn(YouTubeLevel.MODERATE, notification = null) }
    assertThrows(Exception::class.java) { settings.describe(words) }
    assertEquals(strict, settings.read().config)
    // A tunnel that runs is stopped all the same, and the off is only remembered.
    assertTrue(settings.askToTurnOff(running = true) {})
    assertFalse(settings.read().config.enabled)
    assertArrayEquals(before, file.readBytes())

    service.failing = false
    assertFalse(settings.read().config.enabled)
    assertEquals(strict.copy(enabled = false), settings().read().config)
    assertEquals(1, service.created)
  }

  // What breaks a key, for good or for a while.
  private val failures = mapOf<String, () -> Unit>(
    "cannot be read" to { service.broken = true },
    "refused on use" to { service.keys[ALIAS] = refusedKey() },
    "called invalidated" to { service.keys[ALIAS] = InvalidatedKey() },
    "passing error" to { service.failing = true },
  )

  // Each failure on a phone that has a key and no file.
  private fun eachFailure(check: (String) -> Unit) {
    for ((name, fail) in failures) {
      file.delete()
      service.failing = false
      service.create()
      fail()
      service.created = 0
      check(name)
    }
  }

  // No settings were ever saved: every start failed for as long as the key was broken.
  @Test
  fun replacesAKeyThatFailsWhenThereIsNoFile() = eachFailure { name ->
    assertEquals(name, AskedStart.SAVED, settings().askToTurnOn(YouTubeLevel.STRICT, notification = null))
    assertEquals(name, 1, service.created)

    service.failing = false
    assertEquals(name, strict, settings().read().config)
    settings().describe(words)
    assertEquals(name, 1, service.created)
  }

  // A file, even one that will never open, keeps the key.
  @Test
  fun keepsAKeyThatFailsWhileThereIsAFile() = eachFailure { name ->
    for (content in listOf(ByteArray(0), ByteArray(64))) {
      val known = settings()
      known.read()
      val key = service.keys[ALIAS]
      file.writeBytes(content)

      assertThrows(name, Exception::class.java) { known.update { strict } }
      assertEquals(name, AskedStart.UNSAVED, settings().askToTurnOn(youtube = null, notification = null))
      assertSame(name, key, service.keys[ALIAS])
      assertArrayEquals(name, content, file.readBytes())
      assertEquals(name, 0, service.created)
      file.delete()
    }
  }

  // The folder can no longer be listed: nobody can tell whether there is a file.
  @Test
  fun keepsAKeyThatFailsWhenTheFolderCannotBeListed() = eachFailure { name ->
    val link = File(folder, "link").toPath()
    Files.createSymbolicLink(link, folder.toPath())
    val settings = FilterSettingsFile(File(link.toFile(), file.name), seal)
    assertFalse(name, settings.read().failed)
    Files.delete(link)
    Files.createSymbolicLink(link, link)

    val key = service.keys[ALIAS]
    assertThrows(name, Exception::class.java) { settings.update { strict } }
    assertSame(name, key, service.keys[ALIAS])
    assertEquals(name, 0, service.created)
    Files.delete(link)
  }

  // A listing that fails halfway leaves files out, and says nothing of it.
  @Test
  fun keepsAKeyThatFailsWhenTheListingLeavesTheFileOut() = eachFailure { name ->
    val unlisted = object : File(folder, file.name) {
      override fun getParentFile() = object : File(folder.path) {
        override fun list(): Array<String> = emptyArray()
      }
    }
    val settings = FilterSettingsFile(unlisted, seal)
    settings.read()
    file.writeBytes(ByteArray(64))

    val key = service.keys[ALIAS]
    assertThrows(name, Exception::class.java) { settings.update { strict } }
    assertSame(name, key, service.keys[ALIAS])
    assertArrayEquals(name, ByteArray(64), file.readBytes())
  }

  // Such an error says nothing of the key.
  @Test
  fun keepsTheKeyAfterAnErrorOfAnotherKind() {
    val key = service.create()
    connected = { throw ProviderException("Keystore operation failed") }

    assertThrows(ProviderException::class.java) { settings().update { strict } }
    assertSame(key, service.keys[ALIAS])
    assertFalse(file.exists())
  }

  @Test
  fun keepsAKeyThatWorksWhenThereIsNoFile() {
    val key = service.create()

    assertEquals(AskedStart.SAVED, settings().askToTurnOn(youtube = null, notification = null))
    assertSame(key, service.keys[ALIAS])
    assertEquals(1, service.created)
  }

  // The file is looked for once the key has failed, not before.
  @Test
  fun keepsTheKeyOfAFileWrittenJustBeforeTheFailure() {
    settings().update { strict }
    val sealed = file.readBytes()
    file.delete()
    val settings = settings()
    settings.read()
    connected = {
      file.writeBytes(sealed)
      service.failing = true
    }

    assertThrows(Exception::class.java) { settings.update { it.copy(enabled = true) } }
    connected = {}
    service.failing = false
    assertEquals(strict, settings().read().config)
    assertEquals(1, service.created)
  }

  // The second writer starts while the first one is about to replace the key.
  @Test
  fun losesNoWriteThatComesDuringAReplacement() {
    service.create()
    val settings = settings()
    var second: Thread? = null
    connected = {
      connected = {}
      service.failing = true
      second = thread { settings.describe(words) }.also { it.join(200) }
    }

    settings.update { strict }
    second?.join(TimeUnit.SECONDS.toMillis(30))
    assertEquals(strict.copy(notification = words), settings().read().config)
  }

  @Test
  fun triesANewKeyOnlyOnce() = eachFailure { name ->
    service.makesNoKey = true
    val settings = settings()
    assertThrows(name, ProviderException::class.java) { settings.askToTurnOn(youtube = null, notification = null) }
    assertFalse(name, file.exists())
    service.makesNoKey = false

    // The new key is refused too.
    var made = 0
    val refusing = KeystoreSeal(
      ALIAS,
      keystore2,
      connect = { FakeKeyStore(Connection(service, keystore2)).apply { load(null) } },
      createKey = {
        made += 1
        refusedKey().also { service.keys[ALIAS] = it }
      },
    )
    assertThrows(name, InvalidKeyException::class.java) { FilterSettingsFile(file, refusing).update { strict } }
    assertEquals(name, 1, made)
    assertFalse(name, file.exists())
  }

  @Test
  fun losesTheSettingsWhenTheKeystoreHoldsNoKey() {
    settings().update { strict }
    service.keys.clear()
    val before = file.readBytes()

    val settings = settings()
    assertEquals(ConfigRead(FilterConfig(), failed = true, lost = true), settings.read())
    assertThrows(KeyMissingException::class.java) { seal.open(before) }
    assertArrayEquals(before, file.readBytes())
    assertEquals(1, service.created)

    // Only what the person does replaces them, under a new key.
    assertEquals(AskedStart.SAVED, settings.askToTurnOn(youtube = null, notification = null))
    assertEquals(2, service.created)
    assertEquals(FilterConfig.STRONGEST, settings().read().config)
  }

  @Test
  fun losesTheSettingsThatAnotherKeySealed() {
    settings().update { strict }
    service.create()

    assertThrows(AEADBadTagException::class.java) { seal.open(file.readBytes()) }
    assertTrue(settings().read().lost)
  }

  @Test
  fun neverReplacesAKeyThatCannotBeRead() {
    settings().update { strict }
    service.broken = true

    assertEquals(ConfigRead(FilterConfig(), failed = true), settings().read())
    assertThrows(UnrecoverableKeyException::class.java) { seal.seal(byteArrayOf(1)) }
    assertEquals(1, service.created)
  }

  @Test
  fun neverReplacesAKeyThatIsRefusedOnUse() {
    settings().update { strict }
    val refused = refusedKey()
    service.keys[ALIAS] = refused
    val before = file.readBytes()

    assertThrows(InvalidKeyException::class.java) { seal.open(before) }
    assertThrows(InvalidKeyException::class.java) { seal.seal(byteArrayOf(1)) }
    assertEquals(ConfigRead(FilterConfig(), failed = true), settings().read())
    assertEquals(AskedStart.UNSAVED, settings().askToTurnOn(youtube = null, notification = null))
    assertSame(refused, service.keys[ALIAS])
    assertArrayEquals(before, file.readBytes())
    assertEquals(1, service.created)
  }

  // Always-on starts the filter even when no key ever seals, and it can be turned off.
  @Test
  fun turnsOffAFilterThatWasNeverSaved() {
    service.create()
    service.broken = true
    service.makesNoKey = true
    val settings = settings()
    assertThrows(ProviderException::class.java) { settings.askToTurnOn(youtube = null, notification = null) }

    val config = RequestedStart(settings).start()
    assertEquals(FilterConfig(enabled = true), config)
    assertEquals(YouTubeLevel.MODERATE, config.youtube)
    assertTrue(settings.askToTurnOff(running = true) {})
    assertFalse(settings.read().config.enabled)
    assertFalse(file.exists())
    assertEquals(1, service.created)
  }

  @Test
  fun connectsAgainAfterTheKeystoreRestarted() {
    settings().update { strict }
    service.restarts += 1
    assertEquals(strict, settings().read().config)

    // Lost in the middle of a read: unreadable at most, then readable again.
    connected = { service.restarts += 1 }
    val settings = settings()
    assertFalse(settings.read().lost)
    if (!keystore2) {
      assertThrows(KeyStoreException::class.java) { seal.seal(byteArrayOf(1)) }
    }
    connected = {}
    assertEquals(strict, settings.read().config)
    assertEquals(1, service.created)
  }

  // Before Android 12, a look that fails gives null as well, though the service answers just after.
  @Test
  fun looksAgainOnceTheKeystoreAnswers() {
    settings().update { strict }
    service.failingLooks = 1

    val settings = settings()
    assertEquals(keystore2, settings.read().failed)
    assertEquals(strict, settings.read().config)
    assertEquals(1, service.created)
  }

  // Why neither is used to look the key up.
  @Test
  fun standsInForAKeystoreWhoseFailuresLookLikeAMissingKey() {
    service.create()
    val store = FakeKeyStore(Connection(service, keystore2)).apply { load(null) }
    service.failing = true

    assertFalse(store.containsAlias(ALIAS))
    assertNull(store.getEntry(ALIAS, null))
  }
}
