package org.fnyxgroup.flust.video

import java.io.File
import java.io.RandomAccessFile

// What a file holds when its row still says that it is being recorded, at the launch after a crash.
sealed interface RecoveredVideo {
  // The process stopped between the last chunk and the row: the video is whole.
  data object Complete : RecoveredVideo

  // Cut short, with this many good chunks at its start.
  data class Interrupted(val chunks: Long) : RecoveredVideo

  // Stopped before the first full chunk: there is nothing to keep.
  data object Empty : RecoveredVideo

  // It holds at least a chunk, yet its first one does not open. It is shown as damaged rather than
  // deleted, since nothing proves that it was never a video.
  data object Unreadable : RecoveredVideo
}

object VideoRecovery {
  // Reads the chunks in order and changes nothing. A file that cannot be read throws, and is never
  // taken for an empty or a damaged one.
  fun scan(source: ChunkSource, cipher: VideoCipher): RecoveredVideo {
    val fileBytes = source.length()
    val fullChunks = fileBytes / VideoFormat.CHUNK_BYTES
    val stored = ByteArray(VideoFormat.CHUNK_BYTES)
    for (number in 0 until fullChunks) {
      source.readFully(number * VideoFormat.CHUNK_BYTES, stored)
      if (opens(cipher, number, last = false, stored)) continue
      val atEnd = (number + 1) * VideoFormat.CHUNK_BYTES == fileBytes
      if (atEnd && opens(cipher, number, last = true, stored)) return RecoveredVideo.Complete
      return if (number == 0L) RecoveredVideo.Unreadable else RecoveredVideo.Interrupted(number)
    }
    val rest = (fileBytes % VideoFormat.CHUNK_BYTES).toInt()
    if (rest > VideoFormat.OVERHEAD_BYTES) {
      val tail = ByteArray(rest)
      source.readFully(fullChunks * VideoFormat.CHUNK_BYTES, tail)
      if (opens(cipher, fullChunks, last = true, tail)) return RecoveredVideo.Complete
    }
    return if (fullChunks == 0L) RecoveredVideo.Empty else RecoveredVideo.Interrupted(fullChunks)
  }

  // Drops what follows the good chunks. The row says how many there are before this runs, and the
  // reader ignores the rest, so a process stopped between the two loses nothing. A file that is
  // already shorter is left alone: this never makes one longer.
  fun cut(file: File, chunks: Long) {
    require(chunks > 0) { "A recovered video has at least one chunk" }
    val keptBytes = chunks * VideoFormat.CHUNK_BYTES
    if (file.length() <= keptBytes) return
    RandomAccessFile(file, "rw").use { output ->
      output.setLength(keptBytes)
      output.fd.sync()
    }
  }

  private fun opens(cipher: VideoCipher, number: Long, last: Boolean, stored: ByteArray): Boolean {
    val plain = cipher.open(number, last, stored) ?: return false
    plain.fill(0)
    return true
  }
}
