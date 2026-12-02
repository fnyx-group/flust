package org.fnyxgroup.flust.video

import java.io.Closeable
import java.io.File
import java.io.RandomAccessFile

// Where the stored chunks are read from: a file in the app, memory in the tests.
interface ChunkSource : Closeable {
  fun length(): Long

  // Fills the whole buffer, or throws an IOException.
  fun readFully(position: Long, buffer: ByteArray)
}

class FileChunkSource(file: File) : ChunkSource {
  private val input = RandomAccessFile(file, "r")

  override fun length(): Long = input.length()

  override fun readFully(position: Long, buffer: ByteArray) {
    input.seek(position)
    input.readFully(buffer)
  }

  override fun close() = input.close()
}
