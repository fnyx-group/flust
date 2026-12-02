package org.fnyxgroup.flust.video

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.io.IOException
import kotlin.random.Random

class ChunkReaderTest {
  private val video = video(3 * PLAIN + 1_234)
  private val stored = store(video)

  private fun assertDamaged(
    bytes: ByteArray,
    end: VideoEnd = VideoEnd.Complete,
    cipher: VideoCipher = cipher(),
  ) {
    assertThrows(DamagedVideoException::class.java) { openVideo(bytes, end, cipher).use { it.readAll() } }
  }

  private fun change(bytes: ByteArray, position: Int): ByteArray =
    bytes.copyOf().also { it[position] = (it[position].toInt() xor 1).toByte() }

  @Test
  fun readsFromAnyPosition() {
    val random = Random(53)
    openVideo(stored).use { reader ->
      assertEquals(video.size.toLong(), reader.length)
      repeat(2_000) {
        val position = random.nextInt(video.size)
        val buffer = ByteArray(random.nextInt(1, 2 * PLAIN))
        val read = reader.read(position.toLong(), buffer, 0, buffer.size)
        assertTrue(read > 0)
        assertArrayEquals(video.copyOfRange(position, position + read), buffer.copyOf(read))
      }
    }
  }

  @Test
  fun readsIntoTheMiddleOfABuffer() {
    val buffer = ByteArray(10) { 9 }
    assertEquals(4, openVideo(stored).read(0, buffer, 3, 4))
    assertArrayEquals(byteArrayOf(9, 9, 9) + video.copyOf(4) + byteArrayOf(9, 9, 9), buffer)
  }

  @Test
  fun endsAtTheLengthOfTheVideo() {
    val reader = openVideo(stored)
    val buffer = ByteArray(10)
    assertEquals(1, reader.read(video.size - 1L, buffer, 0, 10))
    assertEquals(-1, reader.read(video.size.toLong(), buffer, 0, 10))
    assertEquals(-1, reader.read(Long.MAX_VALUE, buffer, 0, 10))
    assertEquals(0, reader.read(0, buffer, 0, 0))
  }

  @Test
  fun refusesAnAlteredByteAnywhereInAChunk() {
    val inNonce = CHUNK
    val inVideo = CHUNK + VideoFormat.NONCE_BYTES + 40_000
    val inTag = 2 * CHUNK - 1
    for (position in listOf(inNonce, inVideo, inTag, stored.size - 1, 0)) assertDamaged(change(stored, position))
  }

  @Test
  fun readsTheGoodChunksBeforeAnAlteredOne() {
    openVideo(change(stored, 2 * CHUNK + 50)).use { reader ->
      val buffer = ByteArray(100)
      assertEquals(100, reader.read(PLAIN.toLong(), buffer, 0, 100))
      assertArrayEquals(video.copyOfRange(PLAIN, PLAIN + 100), buffer)
      assertThrows(DamagedVideoException::class.java) { reader.read(2L * PLAIN, buffer, 0, 100) }
      assertEquals(100, reader.read(0, buffer, 0, 100))
    }
  }

  @Test
  fun refusesSwappedChunks() {
    assertDamaged(chunk(stored, 1) + chunk(stored, 0) + chunk(stored, 2) + chunk(stored, 3))
  }

  @Test
  fun refusesAMissingChunk() {
    assertDamaged(chunk(stored, 1) + chunk(stored, 2) + chunk(stored, 3))
    assertDamaged(chunk(stored, 0) + chunk(stored, 2) + chunk(stored, 3))
  }

  @Test
  fun refusesARepeatedChunk() {
    assertDamaged(chunk(stored, 0) + chunk(stored, 0) + chunk(stored, 1) + chunk(stored, 2) + chunk(stored, 3))
  }

  @Test
  fun refusesAVideoCutAtAChunk() {
    for (count in 1..3) {
      assertThrows(DamagedVideoException::class.java) { openVideo(stored.copyOf(count * CHUNK)) }
    }
  }

  @Test
  fun refusesAVideoCutInsideAChunk() {
    val cuts = listOf(0, 1, VideoFormat.OVERHEAD_BYTES, VideoFormat.OVERHEAD_BYTES + 1, CHUNK - 1, CHUNK + 1, stored.size - 1)
    for (cut in cuts) assertThrows(DamagedVideoException::class.java) { openVideo(stored.copyOf(cut)) }
  }

  @Test
  fun refusesBytesAddedAtTheEnd() {
    assertDamaged(stored + byteArrayOf(0))
    assertDamaged(stored + chunk(stored, 3))
    val whole = store(video(PLAIN))
    assertDamaged(whole + ByteArray(1))
    assertDamaged(whole + whole)
  }

  @Test
  fun refusesAChunkOfAnotherVideo() {
    val otherId = ByteArray(VideoFormat.ID_BYTES) { 1 }
    val other = store(video, cipher(id = otherId))
    assertDamaged(chunk(stored, 0) + chunk(other, 1) + chunk(stored, 2) + chunk(stored, 3))
    assertDamaged(stored, cipher = cipher(id = otherId))
  }

  @Test
  fun refusesAWrongKey() {
    for (position in listOf(0, VideoFormat.KEY_BYTES - 1)) {
      assertDamaged(stored, cipher = cipher(key = change(KEY, position)))
    }
  }

  @Test
  fun refusesAnotherVersion() {
    val data = VideoFormat.associatedData(ID, 5, last = true)
    assertEquals(26, data.size)
    assertEquals(VideoFormat.VERSION, data[0].toInt())
    assertArrayEquals(ID, data.copyOfRange(1, 17))
    assertArrayEquals(byteArrayOf(0, 0, 0, 0, 0, 0, 0, 5), data.copyOfRange(17, 25))
    assertEquals(1, data[25].toInt())
    assertThrows(DamagedVideoException::class.java) { openVideo(sealWithVersion(2)) }
    openVideo(sealWithVersion(VideoFormat.VERSION)).close()
  }

  @Test
  fun refusesTheLastMarkOnAnotherChunk() {
    val middle = cipher().seal(1, last = true, video.copyOfRange(PLAIN, 2 * PLAIN), PLAIN)
    assertDamaged(chunk(stored, 0) + middle + chunk(stored, 2) + chunk(stored, 3))
  }

  @Test
  fun refusesAnEndWithoutTheLastMark() {
    val end = cipher().seal(3, last = false, video.copyOfRange(3 * PLAIN, video.size), 1_234)
    assertDamaged(stored.copyOf(3 * CHUNK) + end)
  }

  @Test
  fun readsAnInterruptedVideoUpToItsGoodChunks() {
    val cutOff = storeCutOff(video)
    for (chunks in 1..3) {
      openVideo(cutOff, VideoEnd.Interrupted(chunks.toLong())).use { reader ->
        assertArrayEquals(video.copyOf(chunks * PLAIN), reader.readAll())
      }
    }
  }

  @Test
  fun ignoresWhatFollowsTheGoodChunksOfAnInterruptedVideo() {
    val cutOff = storeCutOff(video) + ByteArray(500) { 7 }
    openVideo(cutOff, VideoEnd.Interrupted(3)).use { assertArrayEquals(video.copyOf(3 * PLAIN), it.readAll()) }
  }

  @Test
  fun refusesAnInterruptedVideoShorterThanItsRowSays() {
    val cutOff = storeCutOff(video)
    assertDamaged(cutOff, VideoEnd.Interrupted(4))
    assertDamaged(cutOff.copyOf(cutOff.size - 1), VideoEnd.Interrupted(3))
    assertDamaged(cutOff, VideoEnd.Interrupted(0))
    assertDamaged(cutOff, VideoEnd.Interrupted(-1))
    assertDamaged(cutOff, VideoEnd.Interrupted(Long.MAX_VALUE))
  }

  @Test
  fun refusesACompleteVideoReadAsInterruptedAndTheReverse() {
    assertDamaged(store(video(2 * PLAIN)), VideoEnd.Interrupted(2))
    assertDamaged(storeCutOff(video))
  }

  @Test
  fun closesTheSourceWhenItRefusesTheVideo() {
    val source = MemorySource(stored.copyOf(CHUNK))
    assertThrows(DamagedVideoException::class.java) { ChunkReader.open(source, cipher(), VideoEnd.Complete) }
    assertTrue(source.closed)
  }

  @Test
  fun aFileThatCannotBeReadIsNotDamaged() {
    val failing = object : ChunkSource {
      override fun length(): Long = stored.size.toLong()

      override fun readFully(position: Long, buffer: ByteArray) = throw IOException("input")

      override fun close() = Unit
    }
    val error = assertThrows(IOException::class.java) { ChunkReader.open(failing, cipher(), VideoEnd.Complete) }
    assertTrue(error !is DamagedVideoException)
  }

  @Test
  fun readsAFile() {
    val file = File.createTempFile("video", ".bin")
    try {
      file.writeBytes(stored)
      ChunkReader.open(FileChunkSource(file), cipher(), VideoEnd.Complete).use { assertArrayEquals(video, it.readAll()) }
    } finally {
      file.delete()
    }
  }

  // Random damage, from fixed seeds: every byte given back is the video's, or the file is refused.
  @Test
  fun neverGivesAWrongByte() {
    for (seed in 1..60) {
      val random = Random(seed)
      val bytes = damage(random, stored)
      try {
        openVideo(bytes).use { reader ->
          val buffer = ByteArray(5_000)
          repeat(20) {
            val position = random.nextInt(video.size)
            val read = reader.read(position.toLong(), buffer, 0, buffer.size)
            if (read > 0) assertArrayEquals("seed $seed", video.copyOfRange(position, position + read), buffer.copyOf(read))
          }
        }
      } catch (refused: DamagedVideoException) {
        continue
      }
    }
  }

  private fun damage(random: Random, bytes: ByteArray): ByteArray = when (random.nextInt(4)) {
    0 -> bytes.copyOf(random.nextInt(bytes.size))
    1 -> change(bytes, random.nextInt(bytes.size))
    2 -> bytes + ByteArray(random.nextInt(1, CHUNK)) { random.nextInt().toByte() }
    else -> {
      val start = random.nextInt(bytes.size)
      val end = random.nextInt(start, bytes.size)
      bytes.copyOf(start) + bytes.copyOfRange(end, bytes.size)
    }
  }

  // One last chunk whose authenticated version is the given one.
  private fun sealWithVersion(version: Int): ByteArray {
    val nonce = ByteArray(VideoFormat.NONCE_BYTES)
    val cipher = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(
      javax.crypto.Cipher.ENCRYPT_MODE,
      javax.crypto.spec.SecretKeySpec(KEY, "AES"),
      javax.crypto.spec.GCMParameterSpec(128, nonce),
    )
    cipher.updateAAD(VideoFormat.associatedData(ID, 0, last = true).also { it[0] = version.toByte() })
    return nonce + cipher.doFinal(video(100))
  }
}
