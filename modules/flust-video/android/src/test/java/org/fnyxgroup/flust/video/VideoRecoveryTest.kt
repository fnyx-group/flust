package org.fnyxgroup.flust.video

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.File
import java.io.IOException

class VideoRecoveryTest {
  private val video = video(3 * PLAIN + 1_234)

  private fun scan(bytes: ByteArray, cipher: VideoCipher = cipher()): RecoveredVideo = VideoRecovery.scan(MemorySource(bytes), cipher)

  private fun expectedAfterCut(cut: Int): RecoveredVideo {
    val chunks = (cut / CHUNK).toLong()
    return if (chunks == 0L) RecoveredVideo.Empty else RecoveredVideo.Interrupted(chunks)
  }

  @Test
  fun keepsTheGoodChunksOfARecordingCutAnywhere() {
    val whole = store(video)
    val aroundEachChunk = (0..3).flatMap { number ->
      listOf(-1, 0, 1, VideoFormat.NONCE_BYTES, VideoFormat.OVERHEAD_BYTES, VideoFormat.OVERHEAD_BYTES + 1, 30_000)
        .map { number * CHUNK + it }
    }
    val cuts = (aroundEachChunk + (whole.size - 1)).filter { it in 0 until whole.size }
    for (cut in cuts) {
      val bytes = whole.copyOf(cut)
      val recovered = scan(bytes)
      assertEquals("cut at $cut", expectedAfterCut(cut), recovered)
      if (recovered is RecoveredVideo.Interrupted) {
        openVideo(bytes, VideoEnd.Interrupted(recovered.chunks)).use { reader ->
          assertArrayEquals("cut at $cut", video.copyOf(recovered.chunks.toInt() * PLAIN), reader.readAll())
        }
      }
    }
  }

  @Test
  fun keepsTheGoodChunksOfAProcessKilledWhileRecording() {
    assertEquals(RecoveredVideo.Interrupted(3), scan(storeCutOff(video)))
    assertEquals(RecoveredVideo.Empty, scan(storeCutOff(video(PLAIN))))
    assertEquals(RecoveredVideo.Empty, scan(ByteArray(0)))
  }

  @Test
  fun recognizesAWholeVideo() {
    for (size in listOf(1, PLAIN - 1, PLAIN, PLAIN + 1, 3 * PLAIN)) {
      assertEquals(RecoveredVideo.Complete, scan(store(video(size))))
    }
  }

  @Test
  fun stopsAtTheFirstChunkThatDoesNotOpen() {
    val stored = store(video)
    stored[CHUNK + 100] = (stored[CHUNK + 100].toInt() xor 1).toByte()
    assertEquals(RecoveredVideo.Interrupted(1), scan(stored))
  }

  @Test
  fun aChunkOfZerosLeftByAPowerLossIsDropped() {
    assertEquals(RecoveredVideo.Interrupted(2), scan(storeCutOff(video).copyOf(2 * CHUNK) + ByteArray(CHUNK)))
  }

  @Test
  fun aFirstChunkThatDoesNotOpenIsNeverTakenForAnEmptyFile() {
    assertEquals(RecoveredVideo.Unreadable, scan(ByteArray(CHUNK)))
    val wrongKey = cipher(key = ByteArray(VideoFormat.KEY_BYTES))
    assertEquals(RecoveredVideo.Unreadable, scan(storeCutOff(video), wrongKey))
  }

  @Test
  fun aFileThatCannotBeReadThrows() {
    val failing = object : ChunkSource {
      override fun length(): Long = 2L * CHUNK

      override fun readFully(position: Long, buffer: ByteArray) = throw IOException("input")

      override fun close() = Unit
    }
    assertThrows(IOException::class.java) { VideoRecovery.scan(failing, cipher()) }
  }

  @Test
  fun scanningTwiceGivesTheSame() {
    val bytes = storeCutOff(video)
    val before = bytes.copyOf()
    assertEquals(scan(bytes), scan(bytes))
    assertArrayEquals(before, bytes)
  }

  @Test
  fun cutsWhatFollowsTheGoodChunksAndNothingElse() {
    val file = File.createTempFile("video", ".bin")
    try {
      val cutOff = storeCutOff(video)
      file.writeBytes(cutOff + ByteArray(300))
      VideoRecovery.cut(file, 3)
      assertArrayEquals(cutOff, file.readBytes())
      VideoRecovery.cut(file, 3)
      VideoRecovery.cut(file, 9)
      assertArrayEquals(cutOff, file.readBytes())
      assertEquals(RecoveredVideo.Interrupted(3), FileChunkSource(file).use { VideoRecovery.scan(it, cipher()) })
    } finally {
      file.delete()
    }
  }

  @Test
  fun refusesToCutAFileToNothing() {
    val file = File.createTempFile("video", ".bin")
    try {
      file.writeBytes(byteArrayOf(1, 2, 3))
      assertThrows(IllegalArgumentException::class.java) { VideoRecovery.cut(file, 0) }
      assertEquals(3, file.length())
    } finally {
      file.delete()
    }
  }
}
