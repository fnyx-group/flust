package org.fnyxgroup.flust.video

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException

class EraseMarkerTest {
  @get:Rule
  val folder = TemporaryFolder()

  // Whether the marker was there at each sync of the folder.
  private val synced = mutableListOf<Boolean>()
  private val file get() = File(folder.root, EraseMarker.NAME)
  private val marker get() = EraseMarker(folder.root) { synced += file.exists() }

  @Test
  fun isAbsentAtFirst() {
    assertFalse(marker.exists())
  }

  @Test
  fun holdsNoDataAndIsSyncedOnceWritten() {
    marker.write()
    assertTrue(marker.exists())
    assertEquals(0, file.length())
    assertEquals(listOf(true), synced)
  }

  @Test
  fun canBeWrittenAgain() {
    marker.write()
    marker.write()
    assertTrue(marker.exists())
  }

  @Test
  fun isSyncedOnceRemoved() {
    marker.write()
    marker.remove()
    assertFalse(marker.exists())
    assertEquals(listOf(true, false), synced)
  }

  @Test
  fun removingAMarkerAlreadyGoneSucceeds() {
    marker.remove()
    assertFalse(marker.exists())
  }

  @Test
  fun aMarkerThatStaysIsAFailure() {
    // A folder that is not empty cannot be deleted, whatever the rights of the tests.
    File(file, "inside").mkdirs()
    assertThrows(IOException::class.java) { marker.remove() }
  }

  @Test
  fun aSyncThatFailsIsAFailure() {
    val unsynced = EraseMarker(folder.root) { throw IOException("no storage") }
    assertThrows(IOException::class.java) { unsynced.write() }
    assertThrows(IOException::class.java) { unsynced.remove() }
  }

  // Neither answer would be safe here: see EraseMarker.
  @Test
  fun aFolderThatCannotBeReadIsNeitherAnswer() {
    val unreadable = EraseMarker(File(folder.root, "missing")) {}
    assertThrows(IOException::class.java) { unreadable.exists() }
  }

  @Test
  fun isNotAVideo() {
    marker.write()
    assertEquals(emptyList<String>(), VideoFiles(File(folder.root, "videos")).list())
  }
}
