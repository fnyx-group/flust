package org.fnyxgroup.flust.backup

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

class VerifiedWriteTest {
  // One document in memory, empty as the dialog creates it, or holding an older file. The
  // provider can refuse to open it, fail on write, keep fewer bytes than written, change one, keep
  // the old end when it does not truncate, or refuse to delete.
  private class FakeDocuments(
    initial: ByteArray = ByteArray(0),
    val failOpen: Boolean = false,
    val failWrite: Boolean = false,
    val keep: Int? = null,
    val flipFirst: Boolean = false,
    val failDelete: Boolean = false,
  ) : Documents<String> {
    var stored: ByteArray? = initial
    val modes = mutableListOf<Boolean>()

    override fun hasContent(document: String) = (stored?.size ?: 0) > 0

    override fun output(
      document: String,
      replacing: Boolean,
    ): OutputStream {
      modes.add(replacing)
      if (failOpen) throw IOException("Mode not supported")
      val old = stored ?: ByteArray(0)
      return object : ByteArrayOutputStream() {
        override fun write(
          b: ByteArray,
          off: Int,
          len: Int,
        ) {
          if (failWrite) throw IOException("No space left")
          super.write(b, off, len)
        }

        override fun close() {
          var bytes = toByteArray()
          // Without truncation, the old end stays after the new content.
          if (!replacing && old.size > bytes.size) bytes += old.copyOfRange(bytes.size, old.size)
          if (keep != null) bytes = bytes.copyOf(keep)
          if (flipFirst && bytes.isNotEmpty()) bytes[0] = (bytes[0].toInt() xor 1).toByte()
          stored = bytes
        }
      }
    }

    override fun input(document: String): InputStream = ByteArrayInputStream(stored ?: throw IOException("Gone"))

    override fun delete(document: String) {
      if (failDelete) throw IOException("Read only")
      stored = null
    }
  }

  private val file = byteArrayOf(1, 2, 3, 4)
  private val older = byteArrayOf(7, 7, 7, 7, 7, 7)

  @Test
  fun writesTheFileAndKeepsIt() {
    val documents = FakeDocuments()

    writeVerified(documents, "backup", file)

    assertArrayEquals(file, documents.stored)
    assertEquals(listOf(false), documents.modes)
  }

  @Test
  fun truncatesAnOlderFileItReplaces() {
    val documents = FakeDocuments(initial = older)

    writeVerified(documents, "backup", file)

    assertArrayEquals(file, documents.stored)
    assertEquals(listOf(true), documents.modes)
  }

  @Test
  fun deletesTheEmptyDocumentWhenItCannotBeOpened() {
    val documents = FakeDocuments(failOpen = true)

    assertThrows(IOException::class.java) { writeVerified(documents, "backup", file) }
    assertNull(documents.stored)
  }

  @Test
  fun keepsAnOlderFileWhenItCannotBeOpened() {
    val documents = FakeDocuments(initial = older, failOpen = true)

    assertThrows(IOException::class.java) { writeVerified(documents, "backup", file) }
    assertArrayEquals(older, documents.stored)
  }

  @Test
  fun deletesAFileThatCouldNotBeWritten() {
    val documents = FakeDocuments(failWrite = true)

    assertThrows(IOException::class.java) { writeVerified(documents, "backup", file) }
    assertNull(documents.stored)
  }

  @Test
  fun deletesAFileCutShort() {
    val documents = FakeDocuments(keep = 2)

    assertThrows(ReadBackDiffersException::class.java) { writeVerified(documents, "backup", file) }
    assertNull(documents.stored)
  }

  @Test
  fun deletesAFileChangedOnTheWay() {
    val documents = FakeDocuments(flipFirst = true)

    assertThrows(ReadBackDiffersException::class.java) { writeVerified(documents, "backup", file) }
    assertNull(documents.stored)
  }

  @Test
  fun tellsThatAnOlderFileIsLostOnceTheWriteBegan() {
    val failures = listOf(
      FakeDocuments(initial = older, failWrite = true),
      FakeDocuments(initial = older, keep = 2),
      FakeDocuments(initial = older, keep = 2, failDelete = true),
    )

    failures.forEach { documents ->
      val failure = assertThrows(OlderFileLostException::class.java) { writeVerified(documents, "backup", file) }
      assertTrue(failure.cause is IOException)
    }
    assertNull(failures.first().stored)
  }

  @Test
  fun saysNothingOfAnOlderFileWhenThereWasNoneOrWhenItIsStillThere() {
    val failures = listOf(
      FakeDocuments(failWrite = true),
      FakeDocuments(keep = 2),
      FakeDocuments(initial = older, failOpen = true),
    )

    failures.forEach { documents ->
      val failure = assertThrows(IOException::class.java) { writeVerified(documents, "backup", file) }
      assertFalse(failure is OlderFileLostException)
    }
  }

  @Test
  fun reportsTheFailureEvenWhenTheFileCannotBeDeleted() {
    val documents = FakeDocuments(keep = 2, failDelete = true)

    val failure = assertThrows(ReadBackDiffersException::class.java) { writeVerified(documents, "backup", file) }
    assertTrue(failure.suppressed.single() is IOException)
  }
}

class ReadBoundedTest {
  @Test
  fun readsAFileUpToTheLimit() {
    val file = ByteArray(200_000) { it.toByte() }

    assertArrayEquals(file, readBounded(ByteArrayInputStream(file), 200_000))
  }

  @Test
  fun refusesAFileOverTheLimit() {
    assertThrows(TooLargeException::class.java) {
      readBounded(ByteArrayInputStream(ByteArray(200_001)), 200_000)
    }
  }
}
