package org.fnyxgroup.flust.video

import java.io.IOException
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.channels.ClosedChannelException
import java.nio.channels.WritableByteChannel

// Encrypts a video as the muxer writes it, so that only sealed chunks reach the disk. A full chunk
// is held until more video follows: only then is it known not to be the last one.
//
// Closing marks the last chunk. A recording that failed must end with abandon() instead, so that a
// video cut short never reads as whole. Not thread-safe.
class ChunkWriter(
  private val output: OutputStream,
  private val cipher: VideoCipher,
  // Forces what was written to the storage, such as FileDescriptor.sync.
  private val syncOutput: () -> Unit = {},
) : WritableByteChannel {
  private val held = ByteArray(VideoFormat.PLAIN_BYTES)
  private var heldBytes = 0
  private var open = true
  private var failed = false

  // The chunks written, without the one held in memory.
  var chunks = 0L
    private set

  override fun isOpen(): Boolean = open

  override fun write(source: ByteBuffer): Int {
    if (!open) throw ClosedChannelException()
    if (failed) throw IOException("An earlier write of the video failed")
    val length = source.remaining()
    while (source.hasRemaining()) {
      if (heldBytes == held.size) writeHeld(last = false)
      val count = minOf(source.remaining(), held.size - heldBytes)
      source.get(held, heldBytes, count)
      heldBytes += count
    }
    return length
  }

  // Limits what a power loss takes to the video written since.
  fun sync() {
    if (open && !failed) attempt(syncOutput)
  }

  // Nothing is written for a video without a byte. After a failed write there is no last chunk:
  // the file may end with half a chunk, which the recovery drops.
  override fun close() {
    if (!open) return
    open = false
    try {
      if (!failed) {
        if (heldBytes > 0) writeHeld(last = true)
        attempt(syncOutput)
      }
    } finally {
      release()
    }
  }

  // Ends a recording that failed: the held chunk is dropped and the file gets no last chunk.
  fun abandon() {
    if (!open) return
    open = false
    release()
  }

  private fun writeHeld(last: Boolean) {
    attempt {
      output.write(cipher.seal(chunks, last, held, heldBytes))
      if (last) output.flush()
    }
    chunks += 1
    held.fill(0, 0, heldBytes)
    heldBytes = 0
  }

  private fun attempt(task: () -> Unit) {
    try {
      task()
    } catch (error: Exception) {
      failed = true
      throw error
    }
  }

  private fun release() {
    held.fill(0)
    heldBytes = 0
    output.close()
  }
}
