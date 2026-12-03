package org.fnyxgroup.flust.video

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.channels.ClosedChannelException

class ChunkWriterTest {
  private class FullDisk(private val capacity: Int) : OutputStream() {
    val written = ByteArrayOutputStream()
    var closed = false
      private set

    override fun write(value: Int) = write(byteArrayOf(value.toByte()), 0, 1)

    // A full disk keeps the part that fits.
    override fun write(bytes: ByteArray, offset: Int, length: Int) {
      val fits = minOf(length, capacity - written.size())
      written.write(bytes, offset, fits)
      if (fits < length) throw IOException("No space left on device")
    }

    override fun close() {
      closed = true
    }
  }

  @Test
  fun theSizeOfThePiecesDoesNotChangeTheFile() {
    val video = video(2 * PLAIN + 500)
    val whole = store(video, VideoCipher(VERSION, KEY, ID, CountingRandom()), piece = video.size)
    for (piece in listOf(1_000, PLAIN - 1, PLAIN, PLAIN + 1)) {
      assertArrayEquals(whole, store(video, VideoCipher(VERSION, KEY, ID, CountingRandom()), piece))
    }
  }

  @Test
  fun readsBackEverySize() {
    for (size in listOf(1, 2, PLAIN - 1, PLAIN, PLAIN + 1, 2 * PLAIN, 2 * PLAIN + 1)) {
      assertArrayEquals(video(size), openVideo(store(video(size))).readAll())
    }
  }

  @Test
  fun anEmptyVideoWritesNothing() {
    assertEquals(0, store(ByteArray(0)).size)
  }

  @Test
  fun reportsEveryByteAsWrittenAndLeavesTheSourceConsumed() {
    ChunkWriter(ByteArrayOutputStream(), cipher()).use { writer ->
      val source = ByteBuffer.wrap(video(3 * PLAIN + 1))
      assertEquals(3 * PLAIN + 1, writer.write(source))
      assertFalse(source.hasRemaining())
      assertEquals(0, writer.write(source))
    }
  }

  @Test
  fun acceptsADirectBufferAsTheMuxerGives() {
    val video = video(PLAIN + 10)
    val direct = ByteBuffer.allocateDirect(video.size)
    direct.put(video)
    direct.flip()
    val output = ByteArrayOutputStream()
    ChunkWriter(output, cipher()).use { it.write(direct) }
    assertArrayEquals(video, openVideo(output.toByteArray()).readAll())
  }

  @Test
  fun holdsAFullChunkUntilItKnowsWhetherItIsTheLast() {
    val output = ByteArrayOutputStream()
    val writer = ChunkWriter(output, cipher())
    writer.write(ByteBuffer.wrap(video(PLAIN)))
    assertEquals(0, output.size())
    assertEquals(0, writer.chunks)
    writer.write(ByteBuffer.wrap(byteArrayOf(1)))
    assertEquals(CHUNK, output.size())
    assertEquals(1, writer.chunks)
    writer.close()
    assertEquals(CHUNK + 1 + VideoFormat.OVERHEAD_BYTES, output.size())
    assertEquals(2, writer.chunks)
  }

  @Test
  fun noClearVideoReachesTheOutput() {
    val marker = "ftypisommoovmdat"
    val video = marker.repeat(3 * PLAIN / marker.length).toByteArray()
    val stored = String(store(video), Charsets.ISO_8859_1)
    for (name in listOf("ftypisom", "moovmdat", "isommoov")) assertFalse("$name is in the file", stored.contains(name))
  }

  @Test
  fun neverUsesANonceTwice() {
    val stored = store(video(200 * PLAIN))
    val nonces = (0 until 200).map { chunk(stored, it).copyOf(VideoFormat.NONCE_BYTES).hex() }
    assertEquals(200, nonces.toSet().size)
    assertFalse(stored.contentEquals(store(video(200 * PLAIN))))
  }

  @Test
  fun syncsWhenAskedAndWhenClosed() {
    var syncs = 0
    val writer = ChunkWriter(ByteArrayOutputStream(), cipher()) { syncs += 1 }
    writer.sync()
    assertEquals(1, syncs)
    writer.close()
    assertEquals(2, syncs)
    writer.sync()
    writer.close()
    assertEquals(2, syncs)
  }

  @Test
  fun refusesToWriteOnceClosed() {
    val writer = ChunkWriter(ByteArrayOutputStream(), cipher())
    writer.close()
    assertFalse(writer.isOpen)
    assertThrows(ClosedChannelException::class.java) { writer.write(ByteBuffer.wrap(byteArrayOf(1))) }
  }

  @Test
  fun anAbandonedVideoHasNoLastChunk() {
    val output = ByteArrayOutputStream()
    val writer = ChunkWriter(output, cipher())
    writer.writeAll(video(2 * PLAIN + 10), 1_000)
    writer.abandon()
    writer.close()
    val stored = output.toByteArray()
    assertEquals(2 * CHUNK, stored.size)
    assertNull(cipher().open(1, last = true, chunk(stored, 1)))
    assertEquals(RecoveredVideo.Interrupted(2), VideoRecovery.scan(MemorySource(stored), cipher()))
  }

  @Test
  fun aFullDiskKeepsTheGoodChunksAndNeverMarksALastOne() {
    val disk = FullDisk(2 * CHUNK + 100)
    val writer = ChunkWriter(disk, cipher())
    assertThrows(IOException::class.java) { writer.writeAll(video(5 * PLAIN), 1_000) }
    assertThrows(IOException::class.java) { writer.write(ByteBuffer.wrap(byteArrayOf(1))) }
    writer.close()
    assertTrue(disk.closed)
    val stored = disk.written.toByteArray()
    assertEquals(2 * CHUNK + 100, stored.size)
    assertEquals(RecoveredVideo.Interrupted(2), VideoRecovery.scan(MemorySource(stored), cipher()))
  }

  @Test
  fun aDiskThatFillsUpOnTheLastChunkStillClosesTheFile() {
    val disk = FullDisk(CHUNK + 10)
    val writer = ChunkWriter(disk, cipher())
    writer.writeAll(video(PLAIN + 100), 1_000)
    assertThrows(IOException::class.java) { writer.close() }
    assertTrue(disk.closed)
    assertFalse(writer.isOpen)
    assertEquals(RecoveredVideo.Interrupted(1), VideoRecovery.scan(MemorySource(disk.written.toByteArray()), cipher()))
  }

  @Test
  fun aFailedSyncStopsTheVideo() {
    val writer = ChunkWriter(ByteArrayOutputStream(), cipher()) { throw IOException("sync") }
    assertThrows(IOException::class.java) { writer.sync() }
    assertThrows(IOException::class.java) { writer.write(ByteBuffer.wrap(byteArrayOf(1))) }
    writer.close()
  }
}
