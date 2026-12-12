package org.fnyxgroup.flust.backup

import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.text.Normalizer
import javax.crypto.BadPaddingException
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

// Seals and opens a whole backup in memory: a backup holds a few hundred KiB at most, so it is never
// streamed. The key comes from the passphrase with Argon2id and never leaves this class. A new
// Cipher is made at each call, so one BackupCipher may serve calls on several threads.
class BackupCipher(
  private val argon2id: Argon2id,
  private val random: SecureRandom = SecureRandom(),
) {
  // The backup file of the content, with the current version, a new salt and new nonces.
  fun seal(passphrase: String, plain: ByteArray): ByteArray {
    require(plain.size in 1..BackupFormat.MAX_PLAIN_BYTES) { "A backup holds 1 byte to 1 GiB" }
    val salt = ByteArray(BackupFormat.SALT_BYTES).also(random::nextBytes)
    val header = BackupFormat.header(BackupFormat.CURRENT_VERSION, salt)
    val key = derive(passphrase, BackupFormat.CURRENT_VERSION, salt)
    try {
      return sealWithKey(header, key, plain)
    } finally {
      key.fill(0)
    }
  }

  // The content of the backup, once every chunk has passed its check, to the last one. Throws
  // NotABackupException without the signature or with a version below CURRENT_VERSION that flust
  // does not know, then UnknownVersionException above it, NotABackupException for a length no
  // backup has, or WrongPassphraseOrDamagedException, in that order of checks: all
  // but the last cost no derivation.
  fun open(passphrase: String, file: ByteArray): ByteArray {
    if (file.size <= BackupFormat.VERSION_OFFSET || !BackupFormat.isSigned(file)) throw NotABackupException()
    val version = file[BackupFormat.VERSION_OFFSET].toInt() and 0xff
    if (BackupFormat.parameters(version) == null) {
      throw if (version > BackupFormat.CURRENT_VERSION) UnknownVersionException(version) else NotABackupException()
    }
    if (BackupFormat.plainLength(file.size) == null) throw NotABackupException()
    val salt = file.copyOfRange(BackupFormat.SALT_OFFSET, BackupFormat.HEADER_BYTES)
    val key = derive(passphrase, version, salt)
    try {
      return openWithKey(file, key)
    } finally {
      key.fill(0)
    }
  }

  // The passphrase in NFC, so that the same words typed on another keyboard give the same key, then
  // in UTF-8. Argon2id clears these bytes; the String itself cannot be cleared.
  private fun derive(passphrase: String, version: Int, salt: ByteArray): ByteArray {
    require(passphrase.isNotEmpty()) { "The passphrase is empty" }
    val normalized = Normalizer.normalize(passphrase, Normalizer.Form.NFC)
    val parameters = checkNotNull(BackupFormat.parameters(version))
    return argon2id.derive(normalized.toByteArray(StandardCharsets.UTF_8), salt, parameters)
  }

  internal fun sealWithKey(header: ByteArray, key: ByteArray, plain: ByteArray): ByteArray {
    val count = BackupFormat.chunkCount(plain.size)
    val file = ByteArray(BackupFormat.HEADER_BYTES + plain.size + count * BackupFormat.OVERHEAD_BYTES)
    header.copyInto(file)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    // SecretKeySpec keeps its own copy of the key, which cannot be cleared.
    val keySpec = SecretKeySpec(key, "AES")
    var position = BackupFormat.HEADER_BYTES
    for (number in 0 until count) {
      val start = number * BackupFormat.PLAIN_BYTES
      val length = minOf(BackupFormat.PLAIN_BYTES, plain.size - start)
      val nonce = ByteArray(BackupFormat.NONCE_BYTES).also(random::nextBytes)
      cipher.init(Cipher.ENCRYPT_MODE, keySpec, GCMParameterSpec(BackupFormat.TAG_BYTES * 8, nonce))
      cipher.updateAAD(BackupFormat.associatedData(header, number.toLong(), number == count - 1))
      nonce.copyInto(file, position)
      position += BackupFormat.NONCE_BYTES
      position += cipher.doFinal(plain, start, length, file, position)
    }
    return file
  }

  internal fun openWithKey(file: ByteArray, key: ByteArray): ByteArray {
    val plain = ByteArray(BackupFormat.plainLength(file.size) ?: throw NotABackupException())
    val header = file.copyOfRange(0, BackupFormat.HEADER_BYTES)
    val count = BackupFormat.chunkCount(plain.size)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    val keySpec = SecretKeySpec(key, "AES")
    var position = BackupFormat.HEADER_BYTES
    try {
      for (number in 0 until count) {
        val length = minOf(BackupFormat.CHUNK_BYTES, file.size - position)
        val nonce = GCMParameterSpec(BackupFormat.TAG_BYTES * 8, file, position, BackupFormat.NONCE_BYTES)
        cipher.init(Cipher.DECRYPT_MODE, keySpec, nonce)
        cipher.updateAAD(BackupFormat.associatedData(header, number.toLong(), number == count - 1))
        cipher.doFinal(
          file,
          position + BackupFormat.NONCE_BYTES,
          length - BackupFormat.NONCE_BYTES,
          plain,
          number * BackupFormat.PLAIN_BYTES,
        )
        position += length
      }
      return plain
    } catch (refused: BadPaddingException) {
      // AEADBadTagException, which is one: the tag does not match. Any other failure of the cipher
      // says nothing about the file, and is thrown as it is.
      plain.fill(0)
      throw WrongPassphraseOrDamagedException()
    } catch (error: Throwable) {
      plain.fill(0)
      throw error
    }
  }
}
