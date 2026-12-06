package org.fnyxgroup.flust.video

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import java.security.SecureRandom

class VideoVersionTest {
  private val unknown = listOf(-1, 0, VideoFormat.CURRENT_VERSION + 1, 255, 256, 257)

  @Test
  fun readsAVideoOfAKnownVersion() {
    val video = video(PLAIN + 100)
    for (version in 1..VideoFormat.CURRENT_VERSION) {
      val stored = store(video, VideoCipher(version, KEY, ID))
      openVideo(stored, cipher = VideoCipher(version, KEY, ID)).use { assertArrayEquals(video, it.readAll()) }
    }
  }

  // 257 must not pass for 1, which it equals once cut to one byte.
  @Test
  fun refusesAnUnknownVersionWithoutCallingTheVideoDamaged() {
    for (version in unknown) {
      val refused: Exception = assertThrows(UnknownVersionException::class.java) { VideoCipher(version, KEY, ID) }
      assertEquals(version, (refused as UnknownVersionException).version)
      assertFalse(DamagedVideoException::class.java.isInstance(refused))
    }
  }

  // Reading and recovering both need the cipher, so a refused one stops them before the file.
  @Test
  fun anUnknownVersionIsRefusedBeforeTheFileIsRead() {
    val untouched = object : ChunkSource {
      override fun length(): Long = throw AssertionError("The file was read")

      override fun readFully(position: Long, buffer: ByteArray): Unit = throw AssertionError("The file was read")

      override fun close() = Unit
    }
    for (version in unknown) {
      assertThrows(UnknownVersionException::class.java) {
        ChunkReader.open(untouched, VideoCipher(version, KEY, ID), VideoEnd.Complete)
      }
      assertThrows(UnknownVersionException::class.java) { VideoRecovery.scan(untouched, VideoCipher(version, KEY, ID)) }
    }
  }

  // With two versions known, so that a cipher that always used the current one would fail.
  @Test
  fun sealsAndOpensWithTheVersionItIsGiven() {
    val plain = video(100)
    val ciphers = (1..2).associateWith { VideoCipher(it, KEY, ID, SecureRandom(), 1..2) }
    for ((version, cipher) in ciphers) {
      val sealed = cipher.seal(0, last = true, plain, plain.size)
      for ((other, reader) in ciphers) {
        val opened = reader.open(0, last = true, sealed)
        if (other == version) assertArrayEquals(plain, opened) else assertNull(opened)
      }
    }
  }

  @Test
  fun authenticatesTheVersionItIsGiven() {
    for (version in listOf(1, 2, 255)) {
      val data = VideoFormat.associatedData(version, ID, 5, last = true)
      assertEquals(26, data.size)
      assertEquals(version, data[0].toInt() and 0xff)
      assertArrayEquals(VideoFormat.associatedData(1, ID, 5, last = true).copyOfRange(1, 26), data.copyOfRange(1, 26))
    }
    for (version in listOf(-1, 0, 256)) {
      assertThrows(IllegalArgumentException::class.java) { VideoFormat.associatedData(version, ID, 5, last = true) }
    }
  }
}
