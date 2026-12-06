package org.fnyxgroup.flust.video

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import java.security.AlgorithmParameters
import java.security.Key
import java.security.Provider
import java.security.ProviderException
import java.security.SecureRandom
import java.security.Security
import java.security.spec.AlgorithmParameterSpec
import javax.crypto.CipherSpi

class VideoCipherTest {
  @Test
  fun refusesAKeyOrAnIdentifierOfAnotherSize() {
    assertThrows(IllegalArgumentException::class.java) { VideoCipher(VERSION, ByteArray(16), ID) }
    assertThrows(IllegalArgumentException::class.java) { VideoCipher(VERSION, KEY, ByteArray(15)) }
  }

  @Test
  fun sealsOneByteTo64KiB() {
    assertThrows(IllegalArgumentException::class.java) { cipher().seal(0, last = true, ByteArray(1), 0) }
    assertThrows(IllegalArgumentException::class.java) { cipher().seal(0, last = false, ByteArray(PLAIN + 1), PLAIN + 1) }
  }

  @Test
  fun opensNothingShorterOrLongerThanAChunk() {
    for (size in listOf(0, 1, VideoFormat.OVERHEAD_BYTES, CHUNK + 1)) {
      assertNull(cipher().open(0, last = true, ByteArray(size)))
    }
  }

  @Test
  fun keepsItsOwnCopyOfTheIdentifier() {
    val id = ID.copyOf()
    val cipher = VideoCipher(VERSION, KEY, id)
    id.fill(0)
    val sealed = cipher.seal(0, last = true, video(10), 10)
    assertNull(cipher(id = id).open(0, last = true, sealed))
    assertFalse(cipher().open(0, last = true, sealed) == null)
  }

  @Test
  fun canBeUsedAgainAfterARefusedChunk() {
    val cipher = cipher()
    val sealed = cipher.seal(0, last = true, video(10), 10)
    assertNull(cipher.open(1, last = true, sealed))
    assertFalse(cipher.open(0, last = true, sealed) == null)
  }

  // A cipher that fails says nothing about the chunk, so it must not read as a refused one.
  @Test
  fun aFailureOfTheCipherIsNotARefusedChunk() {
    val sealed = cipher().seal(0, last = true, video(10), 10)
    val broken = BrokenProvider()
    Security.insertProviderAt(broken, 1)
    try {
      val cipher = cipher()
      assertThrows(ProviderException::class.java) { cipher.open(0, last = true, sealed) }
    } finally {
      Security.removeProvider(broken.name)
    }
  }
}

private class BrokenProvider : Provider("BrokenForTests", "1", "A cipher that always fails") {
  init {
    put("Cipher.AES/GCM/NoPadding", BrokenCipher::class.java.name)
  }
}

// Loaded by its name, so it needs a public class and constructor.
class BrokenCipher : CipherSpi() {
  override fun engineSetMode(mode: String) = Unit

  override fun engineSetPadding(padding: String) = Unit

  override fun engineGetBlockSize(): Int = 16

  override fun engineGetOutputSize(inputLength: Int): Int = inputLength

  override fun engineGetIV(): ByteArray = ByteArray(0)

  override fun engineGetParameters(): AlgorithmParameters? = null

  override fun engineInit(mode: Int, key: Key, random: SecureRandom) = Unit

  override fun engineInit(mode: Int, key: Key, spec: AlgorithmParameterSpec, random: SecureRandom) = Unit

  override fun engineInit(mode: Int, key: Key, parameters: AlgorithmParameters, random: SecureRandom) = Unit

  override fun engineUpdateAAD(source: ByteArray, offset: Int, length: Int) = Unit

  override fun engineUpdate(input: ByteArray, offset: Int, length: Int): ByteArray = throw ProviderException("broken")

  override fun engineUpdate(input: ByteArray, offset: Int, length: Int, output: ByteArray, outputOffset: Int): Int =
    throw ProviderException("broken")

  override fun engineDoFinal(input: ByteArray?, offset: Int, length: Int): ByteArray = throw ProviderException("broken")

  override fun engineDoFinal(input: ByteArray?, offset: Int, length: Int, output: ByteArray, outputOffset: Int): Int =
    throw ProviderException("broken")
}
