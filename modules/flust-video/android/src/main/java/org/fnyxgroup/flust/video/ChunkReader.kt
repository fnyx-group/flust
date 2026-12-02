package org.fnyxgroup.flust.video

import java.io.Closeable
import java.io.IOException

// How the video's row says it ends.
sealed interface VideoEnd {
  // Recorded to its end: the file stops with a last chunk.
  data object Complete : VideoEnd

  // Cut short, with this many good chunks, all of them full. What follows them is ignored.
  data class Interrupted(val chunks: Long) : VideoEnd
}

class DamagedVideoException : IOException("The video is damaged")

// Reads a video from any position, decrypting one chunk at a time in memory. A chunk gives nothing
// before its tag is checked. Not thread-safe.
class ChunkReader private constructor(
  private val source: ChunkSource,
  private val cipher: VideoCipher,
  private val storedBytes: Long,
  private val hasLast: Boolean,
) : Closeable {
  private val chunks = chunkCount(storedBytes)
  private var current: ByteArray? = null
  private var currentNumber = -1L

  // How much video the file holds.
  val length: Long = storedBytes - chunks * VideoFormat.OVERHEAD_BYTES

  // At least one byte, or -1 at the end of the video.
  fun read(position: Long, buffer: ByteArray, offset: Int, count: Int): Int {
    require(position >= 0 && offset >= 0 && count >= 0 && count <= buffer.size - offset)
    if (count == 0) return 0
    if (position >= length) return -1
    val chunk = chunk(position / VideoFormat.PLAIN_BYTES)
    val start = (position % VideoFormat.PLAIN_BYTES).toInt()
    val read = minOf(count, chunk.size - start)
    chunk.copyInto(buffer, offset, start, start + read)
    return read
  }

  override fun close() {
    forget()
    source.close()
  }

  private fun chunk(number: Long): ByteArray {
    current?.let { if (currentNumber == number) return it }
    forget()
    val position = number * VideoFormat.CHUNK_BYTES
    val stored = ByteArray(minOf(storedBytes - position, VideoFormat.CHUNK_BYTES.toLong()).toInt())
    source.readFully(position, stored)
    val plain = cipher.open(number, hasLast && number == chunks - 1, stored) ?: throw DamagedVideoException()
    current = plain
    currentNumber = number
    return plain
  }

  private fun forget() {
    current?.fill(0)
    current = null
    currentNumber = -1L
  }

  companion object {
    // Throws a DamagedVideoException when the file cannot end as its row says. The end of a whole
    // video is checked at once, so that one whose last chunks are missing is never played. The
    // source is closed when this throws.
    fun open(source: ChunkSource, cipher: VideoCipher, end: VideoEnd): ChunkReader {
      try {
        val fileBytes = source.length()
        val reader = when (end) {
          VideoEnd.Complete -> {
            if (!endsOnChunk(fileBytes)) throw DamagedVideoException()
            ChunkReader(source, cipher, fileBytes, hasLast = true)
          }
          is VideoEnd.Interrupted -> {
            if (end.chunks < 1 || end.chunks > fileBytes / VideoFormat.CHUNK_BYTES) throw DamagedVideoException()
            ChunkReader(source, cipher, end.chunks * VideoFormat.CHUNK_BYTES, hasLast = false)
          }
        }
        reader.chunk(reader.chunks - 1)
        return reader
      } catch (error: Throwable) {
        source.close()
        throw error
      }
    }

    private fun endsOnChunk(bytes: Long): Boolean {
      val rest = bytes % VideoFormat.CHUNK_BYTES
      return bytes > 0 && (rest == 0L || rest > VideoFormat.OVERHEAD_BYTES)
    }

    private fun chunkCount(bytes: Long): Long = (bytes + VideoFormat.CHUNK_BYTES - 1) / VideoFormat.CHUNK_BYTES
  }
}
