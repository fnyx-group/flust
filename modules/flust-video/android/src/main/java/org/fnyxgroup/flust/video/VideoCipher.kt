package org.fnyxgroup.flust.video

import java.security.SecureRandom
import javax.crypto.BadPaddingException
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

// Seals and opens the chunks of one video, with the platform's AES-256-GCM. Not thread-safe.
//
// Writing, reading and recovering a video all need one, so a version flust does not know is refused
// here, with an UnknownVersionException, before anything else is done with the video.
class VideoCipher internal constructor(
  private val version: Int,
  key: ByteArray,
  id: ByteArray,
  private val random: SecureRandom,
  // Only the tests give another range, to seal with a version that does not exist yet.
  knownVersions: IntRange,
) {
  constructor(version: Int, key: ByteArray, id: ByteArray, random: SecureRandom = SecureRandom()) :
    this(version, key, id, random, VideoFormat.KNOWN_VERSIONS)

  private val id: ByteArray
  private val keySpec: SecretKeySpec
  private val cipher: Cipher

  init {
    if (version !in knownVersions) throw UnknownVersionException(version)
    require(key.size == VideoFormat.KEY_BYTES) { "The video key is not 256 bits long" }
    require(id.size == VideoFormat.ID_BYTES) { "The video identifier is not 128 bits long" }
    this.id = id.copyOf()
    keySpec = SecretKeySpec(key, "AES")
    cipher = Cipher.getInstance("AES/GCM/NoPadding")
  }

  // The stored chunk: the nonce, the encrypted bytes, then the tag. The nonce is new at each call.
  fun seal(number: Long, last: Boolean, plain: ByteArray, length: Int): ByteArray {
    require(length in 1..VideoFormat.PLAIN_BYTES) { "A chunk holds 1 byte to 64 KiB" }
    val nonce = ByteArray(VideoFormat.NONCE_BYTES).also(random::nextBytes)
    cipher.init(Cipher.ENCRYPT_MODE, keySpec, GCMParameterSpec(VideoFormat.TAG_BYTES * 8, nonce))
    cipher.updateAAD(VideoFormat.associatedData(version, id, number, last))
    val stored = ByteArray(length + VideoFormat.OVERHEAD_BYTES)
    nonce.copyInto(stored)
    cipher.doFinal(plain, 0, length, stored, VideoFormat.NONCE_BYTES)
    return stored
  }

  // The chunk's video, or null when the chunk does not pass its check. Any other failure of the
  // cipher throws: it says nothing about the chunk, and must not pass a good video off as damaged.
  fun open(number: Long, last: Boolean, stored: ByteArray): ByteArray? {
    if (stored.size <= VideoFormat.OVERHEAD_BYTES || stored.size > VideoFormat.CHUNK_BYTES) return null
    val nonce = GCMParameterSpec(VideoFormat.TAG_BYTES * 8, stored, 0, VideoFormat.NONCE_BYTES)
    cipher.init(Cipher.DECRYPT_MODE, keySpec, nonce)
    cipher.updateAAD(VideoFormat.associatedData(version, id, number, last))
    return try {
      cipher.doFinal(stored, VideoFormat.NONCE_BYTES, stored.size - VideoFormat.NONCE_BYTES)
    } catch (refused: BadPaddingException) {
      // AEADBadTagException, which is one: the tag does not match.
      null
    }
  }
}
