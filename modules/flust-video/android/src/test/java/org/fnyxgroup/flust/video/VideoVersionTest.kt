package org.fnyxgroup.flust.video

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class VideoVersionTest {
  private val unknown = listOf(-1, 0, VideoFormat.CURRENT_VERSION + 1, 255, 256, 257)

  @Test
  fun readsAVideoOfAKnownVersion() {
    val video = video(PLAIN + 100)
    for (version in 1..VideoFormat.CURRENT_VERSION) {
      assertTrue(VideoFormat.isKnown(version))
      val stored = store(video, VideoCipher(version, KEY, ID))
      openVideo(stored, cipher = VideoCipher(version, KEY, ID)).use { assertArrayEquals(video, it.readAll()) }
    }
  }

  // 257 must not pass for 1, which it equals once cut to one byte.
  @Test
  fun refusesAnUnknownVersionWithoutCallingTheVideoDamaged() {
    for (version in unknown) {
      assertFalse(VideoFormat.isKnown(version))
      val refused: Exception = assertThrows(UnknownVersionException::class.java) { VideoCipher(version, KEY, ID) }
      assertEquals(version, (refused as UnknownVersionException).version)
      assertFalse(DamagedVideoException::class.java.isInstance(refused))
    }
  }

  @Test
  fun neitherReadsNorRecoversAnUnknownVersion() {
    val source = MemorySource(store(video(PLAIN + 100)))
    for (version in unknown) {
      assertThrows(UnknownVersionException::class.java) {
        ChunkReader.open(source, VideoCipher(version, KEY, ID), VideoEnd.Complete)
      }
      assertThrows(UnknownVersionException::class.java) { VideoRecovery.scan(source, VideoCipher(version, KEY, ID)) }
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
