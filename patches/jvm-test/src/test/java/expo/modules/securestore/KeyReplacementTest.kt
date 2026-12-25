package expo.modules.securestore

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized
import org.junit.runners.Parameterized.Parameters
import java.io.File
import java.nio.file.Files
import java.security.GeneralSecurityException
import java.security.InvalidKeyException
import java.security.Key
import java.security.KeyStore
import java.security.ProviderException
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import kotlin.concurrent.thread

private const val DATABASE_ITEM = "key_v1-database-key"
private const val ERROR_LOG_ITEM = "key_v1-diagnostics-key"

/** Android's KeyPermanentlyInvalidatedException, which the JDK does not have, is an InvalidKeyException. */
private class InvalidatedException : InvalidKeyException("Key permanently invalidated")

private class Item(val iv: ByteArray, val sealed: ByteArray)

/**
 * Writes items in the order SecureStoreModule does, to a map and its file, as Android keeps
 * preferences. `scripts/secure-store-patch.test.ts` checks that the module goes through the same calls.
 */
private class Store(private val service: Service, private val keystore2: Boolean, private val file: File) {
  private val keyStore = opened(if (keystore2) Keystore2Spi(service) else LegacySpi(service))
  val items = ConcurrentHashMap<String, Item>()

  /** Keys that the cipher refuses, and why. */
  val refused = mutableMapOf<Key, GeneralSecurityException>()

  /** Uses of any key that fail before the Keystore works again. */
  var failingUses = 0
  var generated = 0
  var generating: () -> Unit = {}

  private fun generate(): Key {
    generating()
    generated += 1
    return service.generate(ALIAS)
  }

  private fun itemsStored() = items.isNotEmpty() || !holdsNoItem(file)

  private fun use(key: Key) {
    refused[key]?.let { throw it }
    if (failingUses > 0) {
      failingUses -= 1
      throw InvalidKeyException("Keystore operation failed")
    }
  }

  fun write(name: String, value: String) =
    replacingUnusedKey(requireAuthentication = false, ::itemsStored) { newKey ->
      val key =
        if (newKey || !hasKey(keyStore, ALIAS, itemsStored(), nullMeansMissing = keystore2)) {
          generate()
        } else {
          (keyStore.getEntry(ALIAS, null) as KeyStore.SecretKeyEntry).secretKey
        }
      use(key)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key) }
      items[name] = Item(cipher.iv, cipher.doFinal(value.toByteArray()))
      save()
    }

  fun read(name: String): String? {
    val item = items[name] ?: return null
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, service.keys[ALIAS], GCMParameterSpec(128, item.iv))
    return String(cipher.doFinal(item.sealed))
  }

  fun delete(name: String) {
    items.remove(name)
    save()
  }

  private fun save() {
    val entries = items.keys.joinToString("") { "    <string name=\"$it\">{}</string>\n" }
    file.writeText(HEADER + if (entries.isEmpty()) "<map />\n" else "<map>\n$entries</map>\n")
  }
}

/** As FastXmlSerializer writes it, from Android 7 to 17. */
private const val HEADER = "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n"

@RunWith(Parameterized::class)
class KeyReplacementTest(private val keystore2: Boolean) {
  companion object {
    @JvmStatic
    @Parameters(name = "keystore2={0}")
    fun generations() = listOf(true, false)
  }

  private val folder = Files.createTempDirectory("shared_prefs").toFile()
  private val file = File(folder, "SecureStore.xml")

  @After
  fun removeFolder() {
    folder.deleteRecursively()
  }

  private class Phone(val service: Service, val store: Store) {
    val key get() = service.keys[ALIAS]
  }

  /** What breaks a key, for good or for one use. */
  private val failures =
    mapOf<String, Phone.() -> Unit>(
      "cannot be read" to { service.broken += ALIAS },
      "refused on use" to { store.refused[checkNotNull(key)] = InvalidKeyException("Keystore operation failed") },
      "called invalidated" to { store.refused[checkNotNull(key)] = InvalidatedException() },
      "passing error" to { store.failingUses = 1 },
    )

  /** Each failure, on a phone where both items were written, then those not in [stored] deleted. */
  private fun eachFailure(vararg stored: String, check: Phone.(String) -> Unit) {
    for ((name, fail) in failures) {
      file.delete()
      val phone = Service().let { Phone(it, Store(it, keystore2, file)) }
      phone.store.write(DATABASE_ITEM, "database")
      phone.store.write(ERROR_LOG_ITEM, "log")
      (setOf(DATABASE_ITEM, ERROR_LOG_ITEM) - stored.toSet()).forEach(phone.store::delete)
      phone.fail()
      phone.store.generated = 0
      phone.check(name)
    }
  }

  @Test
  fun `replaces a key that fails once every item is deleted`() = eachFailure { name ->
    store.write(DATABASE_ITEM, "new")
    store.write(ERROR_LOG_ITEM, "new log")

    assertEquals(name, "new", store.read(DATABASE_ITEM))
    assertEquals(name, "new log", store.read(ERROR_LOG_ITEM))
    assertEquals(name, 1, store.generated)
  }

  @Test
  fun `replaces a key that fails when nothing was ever saved`() = eachFailure { name ->
    file.delete()
    store.write(DATABASE_ITEM, "new")

    assertEquals(name, "new", store.read(DATABASE_ITEM))
    assertEquals(name, 1, store.generated)
  }

  @Test
  fun `keeps the key while either item is stored`() {
    for (left in listOf(DATABASE_ITEM, ERROR_LOG_ITEM)) {
      eachFailure(left) { name ->
        val before = key
        val value = if (left == DATABASE_ITEM) "database" else "log"
        for (written in listOf(DATABASE_ITEM, ERROR_LOG_ITEM)) {
          if (name == "passing error") store.failingUses = 1
          assertThrows(name, GeneralSecurityException::class.java) { store.write(written, "new") }
        }

        assertSame(name, before, key)
        assertEquals(name, 0, store.generated)
        // Whole once the Keystore works again.
        assertEquals(name, value, store.read(left))
      }
    }
  }

  // Android gives no item for a file that it could not read.
  @Test
  fun `keeps the key when nobody can tell whether an item is stored`() = eachFailure { name ->
    val before = key
    val whole = file.readText()
    for (unreadable in listOf("", "$HEADER<map", "$HEADER<map>\n    <string name=\"$DATABASE_ITEM\">{}</string>\n</map>\n")) {
      file.writeText(unreadable)
      if (name == "passing error") store.failingUses = 1
      assertThrows(name, GeneralSecurityException::class.java) { store.write(DATABASE_ITEM, "new") }
    }
    file.writeText(whole)
    val copy = File(folder, "SecureStore.xml.bak").apply { createNewFile() }
    if (name == "passing error") store.failingUses = 1
    assertThrows(name, GeneralSecurityException::class.java) { store.write(DATABASE_ITEM, "new") }
    copy.delete()

    assertSame(name, before, key)
    assertEquals(name, 0, store.generated)
  }

  @Test
  fun `keeps a key that works`() {
    val service = Service()
    val store = Store(service, keystore2, file)
    val key = service.generate(ALIAS)

    store.write(DATABASE_ITEM, "new")
    assertSame(key, service.keys[ALIAS])
    assertEquals(0, store.generated)
  }

  // The first error passes, so the second write would be saved under the key about to be replaced.
  @Test
  fun `loses no item written while a key is replaced`() {
    val service = Service()
    val store = Store(service, keystore2, file)
    service.generate(ALIAS)
    store.failingUses = 1
    var second: Thread? = null
    store.generating = {
      store.generating = {}
      second = thread { store.write(ERROR_LOG_ITEM, "log") }.also { it.join(200) }
    }

    store.write(DATABASE_ITEM, "database")
    second?.join(30_000)
    assertEquals("database", store.read(DATABASE_ITEM))
    assertEquals("log", store.read(ERROR_LOG_ITEM))
    assertEquals(1, store.generated)
  }

  @Test
  fun `tries a new key only once`() {
    val asked = mutableListOf<Boolean>()
    val errors = listOf(InvalidKeyException("first"), InvalidKeyException("second"))
    val thrown =
      assertThrows(InvalidKeyException::class.java) {
        replacingUnusedKey(requireAuthentication = false, itemsStored = { false }) { newKey ->
          asked += newKey
          throw errors[asked.size - 1]
        }
      }

    assertSame(errors[1], thrown)
    assertEquals(listOf(false, true), asked)
    assertFalse(writeLock.isLocked)
  }

  @Test
  fun `tries no new key after another error`() {
    var writes = 0
    assertThrows(ProviderException::class.java) {
      replacingUnusedKey(requireAuthentication = false, itemsStored = { false }) {
        writes += 1
        throw ProviderException("Keystore operation failed")
      }
    }
    assertEquals(1, writes)
  }

  // The package handles that key itself, and the write waits for the user.
  @Test
  fun `leaves a key that requires authentication, without the lock`() {
    var writes = 0
    assertThrows(InvalidatedException::class.java) {
      replacingUnusedKey(requireAuthentication = true, itemsStored = { false }) {
        writes += 1
        assertFalse(writeLock.isLocked)
        throw InvalidatedException()
      }
    }
    assertEquals(1, writes)
  }

  @Test
  fun `is certain that nothing is stored only without a file or with an empty map`() {
    assertTrue(holdsNoItem(file))
    file.writeText("$HEADER<map />\n")
    assertTrue(holdsNoItem(file))

    // A listing that fails halfway leaves files out, and says nothing of it.
    val unlisted =
      object : File(file.path) {
        override fun getParentFile() =
          object : File(folder.path) {
            override fun list(): Array<String> = emptyArray()
          }
      }
    assertTrue(holdsNoItem(unlisted))
    file.writeText("$HEADER<map>\n    <string name=\"$DATABASE_ITEM\">{}</string>\n</map>\n")
    assertFalse(holdsNoItem(unlisted))
    file.renameTo(File(folder, "SecureStore.xml.bak"))
    assertFalse(holdsNoItem(unlisted))
    assertTrue(File(folder, "SecureStore.xml.bak").delete())

    // Listed, though it cannot be examined.
    Files.createSymbolicLink(file.toPath(), file.toPath())
    assertFalse(file.exists() || holdsNoItem(file))
    Files.delete(file.toPath())

    assertTrue(file.mkdir())
    assertFalse(holdsNoItem(file))
    assertFalse(holdsNoItem(File(folder, "missing/SecureStore.xml")))
  }
}
