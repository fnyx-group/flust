package org.fnyxgroup.flust.backup

import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom

// The key, the salt and the content of the vectors in test/fixtures/backup-format.tsv.
val KEY = ByteArray(Argon2id.KEY_BYTES) { (it * 7 + 3).toByte() }
val SALT = ByteArray(BackupFormat.SALT_BYTES) { (0xb0 + it).toByte() }
val SIGNATURE = "flustbak".toByteArray(StandardCharsets.US_ASCII)
val HEADER = SIGNATURE + byteArrayOf(1) + SALT

const val PLAIN = BackupFormat.PLAIN_BYTES
const val CHUNK = BackupFormat.CHUNK_BYTES

fun content(length: Int): ByteArray = ByteArray(length) { (it * 31 + (it shr 8)).toByte() }

// The nonces of the vectors: a counter in big endian over 12 bytes.
class CountingRandom(private var next: Int = 0) : SecureRandom() {
  override fun nextBytes(bytes: ByteArray) {
    val counter = ByteBuffer.allocate(Int.SIZE_BYTES).putInt(next).array()
    bytes.fill(0)
    counter.copyInto(bytes, bytes.size - counter.size)
    next += 1
  }
}

// Argon2id with OpenSSL replaced: the key is the SHA-256 of the password and the salt, so another
// passphrase or another salt gives another key. Records the passwords and the salts it was given.
class FakeArgon2id {
  val passwords = mutableListOf<ByteArray>()
  val salts = mutableListOf<ByteArray>()

  val argon2id =
    Argon2id { password, salt, _, _, _, key ->
      passwords += password.copyOf()
      salts += salt.copyOf()
      val digest = MessageDigest.getInstance("SHA-256")
      digest.update(password)
      digest.update(salt)
      digest.digest().copyInto(key)
      true
    }
}

fun ByteArray.hex(): String = joinToString("") { "%02x".format(it) }

fun String.unhex(): ByteArray = chunked(2).map { it.toInt(16).toByte() }.toByteArray()
