package org.fnyxgroup.flust.filter

import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.spec.GCMParameterSpec

// AES-GCM under a key of the JDK, as the Keystore seals it, and broken on demand, as a passing
// Keystore error breaks it.
class TestSeal : SettingsSeal {
  private val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

  @Volatile var broken = false

  // Opens, but does not seal.
  @Volatile var readOnly = false

  override fun seal(plain: ByteArray): ByteArray {
    check(!broken && !readOnly) { "Keystore unavailable" }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key)
    return cipher.iv + cipher.doFinal(plain)
  }

  override fun sealWithNewKey(plain: ByteArray): ByteArray = throw AssertionError("This key is never replaced")

  override fun open(sealed: ByteArray): ByteArray {
    check(!broken) { "Keystore unavailable" }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, sealed, 0, 12))
    return cipher.doFinal(sealed, 12, sealed.size - 12)
  }
}
