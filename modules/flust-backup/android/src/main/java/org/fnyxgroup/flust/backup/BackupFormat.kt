package org.fnyxgroup.flust.backup

import java.io.IOException
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets

// The file is signed as a backup, with a version above those flust knows: a newer flust made it, unless
// the byte of the version was damaged. Refused before any derivation, so a file cannot make
// flust spend more memory than its own versions ask for.
class UnknownVersionException(val version: Int) : IOException("Unknown backup format version $version")

// The file does not start with the signature of a backup, or its length does not fit the format: it
// is not a backup, or it was cut short.
class NotABackupException : IOException("Not a flust backup")

// A chunk failed its check. With the first chunk, a wrong passphrase and a damaged file look the same.
class WrongPassphraseOrDamagedException : IOException("Wrong passphrase, or damaged backup")

// A backup file is a header in clear, made of the signature, the format version on one byte and the
// salt of the key, then the content in chunks. Each chunk is its nonce, up to 64 KiB of encrypted
// content, then its tag. Only the last one may be shorter (docs/decisions/0054-encrypted-backup.md).
object BackupFormat {
  // New backups are written with it. A version sets the Argon2id parameters, so changing them needs a
  // new version, and older ones stay readable.
  const val CURRENT_VERSION = 1

  // The first bytes of every backup, "flustbak" in ASCII, so that a file of another kind is never
  // taken for a backup of a newer flust.
  private val SIGNATURE: ByteArray = "flustbak".toByteArray(StandardCharsets.US_ASCII)

  const val SIGNATURE_BYTES = 8

  init {
    check(SIGNATURE.size == SIGNATURE_BYTES) { "The signature is not $SIGNATURE_BYTES bytes long" }
  }

  const val VERSION_OFFSET = SIGNATURE_BYTES
  const val SALT_OFFSET = VERSION_OFFSET + 1
  const val SALT_BYTES = Argon2id.SALT_BYTES
  const val HEADER_BYTES = SALT_OFFSET + SALT_BYTES
  const val NONCE_BYTES = 12
  const val TAG_BYTES = 16

  // The most content one chunk holds.
  const val PLAIN_BYTES = 64 * 1024

  // What a chunk adds to the content it holds.
  const val OVERHEAD_BYTES = NONCE_BYTES + TAG_BYTES

  const val CHUNK_BYTES = PLAIN_BYTES + OVERHEAD_BYTES

  // Far above any backup, and low enough that the length of a file never overflows an Int.
  const val MAX_PLAIN_BYTES = 1 shl 30

  // The derivation of each version, and nothing for a version flust does not know.
  fun parameters(version: Int): Argon2Parameters? =
    when (version) {
      1 -> Argon2id.BACKUP_V1
      else -> null
    }

  // What a chunk authenticates besides its content: the whole header, the chunk's number in big
  // endian, and whether it is the last one. A chunk that is moved, taken from another backup or passed
  // off as the end is refused, and so is a header that was changed.
  fun associatedData(header: ByteArray, number: Long, last: Boolean): ByteArray {
    require(header.size == HEADER_BYTES) { "The header is not $HEADER_BYTES bytes long" }
    val data = ByteBuffer.allocate(HEADER_BYTES + Long.SIZE_BYTES + 1)
    data.put(header)
    data.putLong(number)
    data.put(if (last) 1.toByte() else 0.toByte())
    return data.array()
  }

  // The header of a new backup.
  fun header(version: Int, salt: ByteArray): ByteArray {
    require(salt.size == SALT_BYTES) { "The salt is not $SALT_BYTES bytes long" }
    val header = ByteArray(HEADER_BYTES)
    SIGNATURE.copyInto(header)
    header[VERSION_OFFSET] = version.toByte()
    salt.copyInto(header, SALT_OFFSET)
    return header
  }

  // Whether the file starts with the signature of a backup.
  fun isSigned(file: ByteArray): Boolean =
    file.size >= SIGNATURE_BYTES && SIGNATURE.indices.all { file[it] == SIGNATURE[it] }

  // The number of chunks of a content of this length.
  fun chunkCount(plainLength: Int): Int = (plainLength + PLAIN_BYTES - 1) / PLAIN_BYTES

  // The length of the content of a file this long, or null when no backup is this long: every chunk
  // but the last is full, the last holds at least one byte, and the content is at most
  // MAX_PLAIN_BYTES, so that a huge file is refused before anything is allocated.
  fun plainLength(fileLength: Int): Int? {
    val body = fileLength - HEADER_BYTES
    if (body <= OVERHEAD_BYTES) return null
    val rest = body % CHUNK_BYTES
    if (rest in 1..OVERHEAD_BYTES) return null
    val count = body / CHUNK_BYTES + if (rest > 0) 1 else 0
    val plain = body - count * OVERHEAD_BYTES
    return if (plain > MAX_PLAIN_BYTES) null else plain
  }
}
