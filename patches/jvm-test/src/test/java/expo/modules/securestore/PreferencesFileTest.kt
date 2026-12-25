package expo.modules.securestore

import org.junit.After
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
import java.io.IOException
import java.nio.file.Files
import kotlin.concurrent.thread

@RunWith(Parameterized::class)
class PreferencesFileTest(private val keystore2: Boolean) {
  companion object {
    @JvmStatic
    @Parameters(name = "keystore2={0}")
    fun generations() = listOf(true, false)
  }

  private val folder = Files.createTempDirectory("shared_prefs").toFile()
  private val disk = Disk(folder)
  private val service = Service()

  @After
  fun removeFolder() {
    folder.setWritable(true)
    folder.deleteRecursively()
  }

  private fun launch() = Store(service, keystore2, disk)

  private fun storeBoth() {
    val store = launch()
    store.write(DATABASE_ITEM, "database")
    store.write(ERROR_LOG_ITEM, "log")
  }

  /** What the app and its error log do when they take the file for an empty one. */
  private fun assertRefused(store: Store) {
    val text = disk.file.readText()
    val key = service.keys[ALIAS]
    for (name in listOf(DATABASE_ITEM, ERROR_LOG_ITEM)) {
      assertThrows(IOException::class.java) { store.read(name) }
      assertThrows(IOException::class.java) { store.write(name, "new") }
      assertThrows(IOException::class.java) { store.delete(name) }
    }
    assertEquals(text, disk.file.readText())
    assertSame(key, service.keys[ALIAS])
  }

  @Test
  fun `refuses everything while the file cannot be read, then finds the items`() {
    storeBoth()
    disk.readsFail = true
    val store = launch()
    assertRefused(store)

    disk.readsFail = false
    // Without a new launch, though Android keeps the list it has.
    assertEquals("database", store.read(DATABASE_ITEM))
    assertEquals("log", launch().read(ERROR_LOG_ITEM))
  }

  @Test
  fun `keeps a damaged file until a confirmed erase, then starts as new`() {
    storeBoth()
    disk.file.writeText(disk.file.readText().dropLast(20))
    val store = launch()
    assertRefused(store)

    store.delete(DATABASE_ITEM, erase = true)
    store.delete(ERROR_LOG_ITEM)
    assertNull(store.read(DATABASE_ITEM))
    store.write(DATABASE_ITEM, "new")
    assertEquals("new", launch().read(DATABASE_ITEM))
  }

  // The erase found nothing to remove, and both the file and the key stayed broken.
  @Test
  fun `starts as new after an erase of a damaged file whose key is broken`() {
    storeBoth()
    disk.file.writeText("$HEADER<map")
    service.broken += ALIAS
    val store = launch()

    store.delete(DATABASE_ITEM, erase = true)
    store.write(DATABASE_ITEM, "new")
    assertEquals("new", launch().read(DATABASE_ITEM))
  }

  @Test
  fun `erases one item only when the file can be read again`() {
    storeBoth()
    disk.readsFail = true
    val store = launch()
    disk.readsFail = false

    store.delete(DATABASE_ITEM, erase = true)
    assertNull(store.read(DATABASE_ITEM))
    assertEquals("log", store.read(ERROR_LOG_ITEM))
  }

  @Test
  fun `says that an erase failed when the file stays`() {
    storeBoth()
    disk.file.writeText("$HEADER<map")
    val store = launch()
    folder.setWritable(false)

    assertThrows(IOException::class.java) { store.delete(DATABASE_ITEM, erase = true) }
    assertTrue(disk.file.exists())
  }

  @Test
  fun `starts as today without a file or with an empty one`() {
    for (text in listOf(null, "", "$HEADER<map />\n")) {
      disk.file.delete()
      text?.let(disk.file::writeText)
      val store = launch()
      assertNull(store.read(DATABASE_ITEM))
      store.write(DATABASE_ITEM, "new")
      assertEquals("new", launch().read(DATABASE_ITEM))
    }
  }

  // Android takes the copy back by itself, over a file cut short.
  @Test
  fun `finds the items in the copy left by a write cut short`() {
    storeBoth()
    disk.file.renameTo(disk.copy)
    disk.file.writeText("$HEADER<ma")

    assertEquals("database", launch().read(DATABASE_ITEM))
    assertFalse(disk.copy.exists())
  }

  // The write said that all was well, and the item was gone at the next launch.
  @Test
  fun `throws when an item does not reach the disk, and gives it to no read`() {
    for (text in listOf(null, "$HEADER<map />\n")) {
      disk.copy.delete()
      disk.file.delete()
      text?.let(disk.file::writeText)
      disk.writesFail = true
      val store = launch()
      assertThrows(IOException::class.java) { store.write(DATABASE_ITEM, "new") }
      assertNull(store.read(DATABASE_ITEM))

      disk.writesFail = false
      store.write(DATABASE_ITEM, "newer")
      assertEquals("newer", launch().read(DATABASE_ITEM))
    }
  }

  @Test
  fun `keeps the item that a failed write would have replaced`() {
    storeBoth()
    val store = launch()
    disk.writesFail = true
    assertThrows(IOException::class.java) { store.write(ERROR_LOG_ITEM, "new") }
    assertEquals("log", store.read(ERROR_LOG_ITEM))

    disk.writesFail = false
    assertEquals("log", launch().read(ERROR_LOG_ITEM))
    assertEquals("database", launch().read(DATABASE_ITEM))
  }

  // During a write, the file is not whole.
  @Test
  fun `waits for a write before it calls the file unreadable`() {
    disk.file.writeText("$HEADER<ma")
    writeLock.lock()
    var error: Throwable? = null
    val reader = thread { error = runCatching { checkReadable(disk.file, { true }, {}) }.exceptionOrNull() }
    try {
      reader.join(200)
      disk.file.writeText("$HEADER<map />\n")
    } finally {
      writeLock.unlock()
    }
    reader.join(30_000)
    assertNull(error)
  }
}
