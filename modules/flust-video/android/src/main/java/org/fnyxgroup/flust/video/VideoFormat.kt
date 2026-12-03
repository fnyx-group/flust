package org.fnyxgroup.flust.video

import java.io.IOException
import java.nio.ByteBuffer

// This build of flust does not know the format of the video. It says nothing about its chunks, so it
// must never be shown as damage.
class UnknownVersionException(val version: Int) : IOException("Unknown video format version $version")

// A video file is its chunks and nothing else: the version, the key and the identifier are in the
// video's database row. Each chunk is its nonce, up to 64 KiB of encrypted video, then its tag. Only
// the last one may be shorter, so a position in the video gives its chunk by arithmetic alone
// (docs/decisions/0053-video-journal-encryption.md).
object VideoFormat {
  // New videos are written with it. The version of any other video comes from its row, so that a
  // newer format never changes how an older video is read.
  const val CURRENT_VERSION = 1

  const val KEY_BYTES = 32
  const val ID_BYTES = 16
  const val NONCE_BYTES = 12
  const val TAG_BYTES = 16

  // The most video one chunk holds.
  const val PLAIN_BYTES = 64 * 1024

  // What a chunk adds to the video it holds.
  const val OVERHEAD_BYTES = NONCE_BYTES + TAG_BYTES

  const val CHUNK_BYTES = PLAIN_BYTES + OVERHEAD_BYTES

  private const val MAX_VERSION = 255

  private const val ASSOCIATED_BYTES = 1 + ID_BYTES + Long.SIZE_BYTES + 1

  fun isKnown(version: Int): Boolean = version in 1..CURRENT_VERSION

  // What a chunk authenticates besides its content: the version, the video, the chunk's number in
  // big endian, and whether it is the last one. A chunk that is moved, taken from another video or
  // passed off as the end is refused.
  fun associatedData(version: Int, id: ByteArray, number: Long, last: Boolean): ByteArray {
    require(version in 1..MAX_VERSION) { "The version does not fit in one byte" }
    val data = ByteBuffer.allocate(ASSOCIATED_BYTES)
    data.put(version.toByte())
    data.put(id)
    data.putLong(number)
    data.put(if (last) 1.toByte() else 0.toByte())
    return data.array()
  }
}
