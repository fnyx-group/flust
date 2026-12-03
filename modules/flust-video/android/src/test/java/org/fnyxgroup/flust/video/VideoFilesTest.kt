package org.fnyxgroup.flust.video

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException

class VideoFilesTest {
  @get:Rule
  val folder = TemporaryFolder()

  private val directory get() = File(folder.root, "videos")
  private val files get() = VideoFiles(directory)

  private fun create(name: String) = File(directory.apply { mkdirs() }, name).apply { writeText("video") }

  @Test
  fun listsNothingBeforeTheFirstVideo() {
    assertEquals(emptyList<String>(), files.list())
  }

  @Test
  fun listsEveryFile() {
    create("b")
    create("a")
    assertEquals(listOf("a", "b"), files.list())
  }

  // An empty list here would show every video as missing.
  @Test
  fun aFolderThatCannotBeReadIsNotAnEmptyOne() {
    directory.writeText("not a folder")
    assertThrows(IOException::class.java) { files.list() }
  }

  @Test
  fun deletesOneFileOnly() {
    create("a")
    create("b")
    files.delete("a")
    assertEquals(listOf("b"), files.list())
  }

  @Test
  fun deletingAFileAlreadyGoneSucceeds() {
    files.delete("a")
    assertEquals(emptyList<String>(), files.list())
  }

  @Test
  fun aFileThatStaysIsAFailure() {
    // A folder that is not empty cannot be deleted, whatever the rights of the tests.
    File(directory, "a").mkdirs()
    create("a/inside")
    assertThrows(IOException::class.java) { files.delete("a") }
  }

  @Test
  fun neverLeavesTheFolder() {
    val outside = File(folder.root, "flust.db").apply { writeText("database") }
    create("a")
    for (name in listOf("", ".", "..", "../flust.db", "a/../../flust.db", "/etc/hosts")) {
      assertThrows(IllegalArgumentException::class.java) { files.delete(name) }
    }
    assertTrue(outside.exists())
    assertEquals(listOf("a"), files.list())
  }
}
