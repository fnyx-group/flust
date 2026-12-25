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
import java.io.IOException
import java.nio.file.Files
import java.security.GeneralSecurityException
import java.security.InvalidKeyException
import java.security.ProviderException
import kotlin.concurrent.thread

@RunWith(Parameterized::class)
class KeyReplacementTest(private val keystore2: Boolean) {
  companion object {
    @JvmStatic
    @Parameters(name = "keystore2={0}")
    fun generations() = listOf(true, false)
  }

  private val folder = Files.createTempDirectory("shared_prefs").toFile()
  private val disk = Disk(folder)
  private val file = disk.file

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
      val phone = Service().let { Phone(it, Store(it, keystore2, disk)) }
      phone.store.write(DATABASE_ITEM, "database")
      phone.store.write(ERROR_LOG_ITEM, "log")
      (setOf(DATABASE_ITEM, ERROR_LOG_ITEM) - stored.toSet()).forEach { phone.store.delete(it) }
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
    file.writeText("$HEADER<map")
    assertThrows(name, IOException::class.java) { store.write(DATABASE_ITEM, "new") }
    file.writeText(whole)
    disk.copy.writeText("$HEADER<map")
    assertThrows(name, IOException::class.java) { store.write(DATABASE_ITEM, "new") }

    // Unreadable only once the key has failed: too late for the write to notice first.
    file.writeText(whole)
    store.using = { file.writeText("$HEADER<map") }
    if (name == "passing error") store.failingUses = 1
    if (name != "cannot be read") {
      assertThrows(name, GeneralSecurityException::class.java) { store.write(DATABASE_ITEM, "new") }
    }

    assertSame(name, before, key)
    assertEquals(name, 0, store.generated)
  }

  @Test
  fun `keeps a key that works`() {
    val service = Service()
    val store = Store(service, keystore2, disk)
    val key = service.generate(ALIAS)

    store.write(DATABASE_ITEM, "new")
    assertSame(key, service.keys[ALIAS])
    assertEquals(0, store.generated)
  }

  // The first error passes, so the second write would be saved under the key about to be replaced.
  @Test
  fun `loses no item written while a key is replaced`() {
    val service = Service()
    val store = Store(service, keystore2, disk)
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
    // The last two: written by another serializer, and a first write cut short before its first byte.
    for (empty in listOf("$HEADER<map />\n", "<map></map>", "")) {
      file.writeText(empty)
      assertTrue(holdsNoItem(file))
    }
    for (doubtful in listOf("$HEADER<map", "$HEADER<map>\n", "$HEADER</map>", "\u0000", HEADER)) {
      file.writeText(doubtful)
      assertFalse(holdsNoItem(file))
    }
    file.delete()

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
    file.renameTo(disk.copy)
    assertFalse(holdsNoItem(unlisted))
    assertTrue(disk.copy.delete())

    // Listed, though it cannot be examined.
    Files.createSymbolicLink(file.toPath(), file.toPath())
    assertFalse(file.exists() || holdsNoItem(file))
    Files.delete(file.toPath())

    assertTrue(file.mkdir())
    assertFalse(holdsNoItem(file))
    assertFalse(holdsNoItem(File(folder, "missing/SecureStore.xml")))
  }
}
