package org.fnyxgroup.flust.video

import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.nio.ByteBuffer
import java.security.SecureRandom

val KEY = ByteArray(VideoFormat.KEY_BYTES) { (it * 7 + 3).toByte() }
val ID = ByteArray(VideoFormat.ID_BYTES) { (0xa0 + it).toByte() }

// The version of the vectors.
const val VERSION = 1

const val PLAIN = VideoFormat.PLAIN_BYTES
const val CHUNK = VideoFormat.CHUNK_BYTES

// The video of the vectors.
fun video(length: Int): ByteArray = ByteArray(length) { (it * 31 + (it shr 8)).toByte() }

// The nonces of the vectors: a counter in big endian over 12 bytes.
class CountingRandom(private var next: Int = 0) : SecureRandom() {
  override fun nextBytes(bytes: ByteArray) {
    val counter = ByteBuffer.allocate(Int.SIZE_BYTES).putInt(next).array()
    bytes.fill(0)
    counter.copyInto(bytes, bytes.size - counter.size)
    next += 1
  }
}

fun cipher(key: ByteArray = KEY, id: ByteArray = ID): VideoCipher = VideoCipher(VERSION, key, id)

// The stored file of a video, written in pieces of the given size.
fun store(video: ByteArray, cipher: VideoCipher = cipher(), piece: Int = 10_007): ByteArray {
  val output = ByteArrayOutputStream()
  ChunkWriter(output, cipher).use { writer -> writer.writeAll(video, piece) }
  return output.toByteArray()
}

// What is on the disk when the process dies before the recording is closed.
fun storeCutOff(video: ByteArray, cipher: VideoCipher = cipher()): ByteArray {
  val output = ByteArrayOutputStream()
  ChunkWriter(output, cipher).writeAll(video, 10_007)
  return output.toByteArray()
}

fun ChunkWriter.writeAll(video: ByteArray, piece: Int) {
  for (start in video.indices step piece) {
    write(ByteBuffer.wrap(video, start, minOf(piece, video.size - start)))
  }
}

class MemorySource(private val bytes: ByteArray) : ChunkSource {
  var closed = false
    private set

  override fun length(): Long = bytes.size.toLong()

  override fun readFully(position: Long, buffer: ByteArray) {
    if (position + buffer.size > bytes.size) throw EOFException()
    bytes.copyInto(buffer, 0, position.toInt(), position.toInt() + buffer.size)
  }

  override fun close() {
    closed = true
  }
}

fun openVideo(
  stored: ByteArray,
  end: VideoEnd = VideoEnd.Complete,
  cipher: VideoCipher = cipher(),
): ChunkReader = ChunkReader.open(MemorySource(stored), cipher, end)

fun ChunkReader.readAll(piece: Int = 9_001): ByteArray {
  val output = ByteArrayOutputStream()
  val buffer = ByteArray(piece)
  while (true) {
    val read = read(output.size().toLong(), buffer, 0, buffer.size)
    if (read == -1) return output.toByteArray()
    output.write(buffer, 0, read)
  }
}

fun chunk(stored: ByteArray, number: Int): ByteArray = stored.copyOfRange(number * CHUNK, minOf((number + 1) * CHUNK, stored.size))

fun ByteArray.hex(): String = joinToString("") { "%02x".format(it) }
