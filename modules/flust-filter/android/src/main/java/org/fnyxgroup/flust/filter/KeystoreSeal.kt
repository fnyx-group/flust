package org.fnyxgroup.flust.filter

import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// The Keystore answered that it holds no such key: what the key sealed can never be read again.
class KeyMissingException : GeneralSecurityException("The Keystore holds no key for the filter settings")

// AES-GCM under one key of the Android Keystore. A key made under an alias replaces the one that is
// there, so a key is made only to seal, once the Keystore has answered that there is none, or when
// `sealWithNewKey` is asked to replace it. Any other failure throws, and may pass (docs/decisions/0047).
//
// `nullMeansMissing`: from Android 12, `getKey` gives null for a missing key only, and throws for any
// error. `getEntry` and `containsAlias` never tell the two apart. `connect` opens the Keystore again
// each time: before Android 12, a connection to a service that has restarted stays dead.
class KeystoreSeal(
  private val alias: String,
  private val nullMeansMissing: Boolean,
  private val connect: () -> KeyStore,
  private val createKey: () -> SecretKey,
) : SettingsSeal {
  override fun seal(plain: ByteArray): ByteArray = sealUnder(find() ?: createKey(), plain)

  override fun sealWithNewKey(plain: ByteArray): ByteArray = sealUnder(createKey(), plain)

  private fun sealUnder(key: SecretKey, plain: ByteArray): ByteArray {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.ENCRYPT_MODE, key)
    return cipher.iv + cipher.doFinal(plain)
  }

  override fun open(sealed: ByteArray): ByteArray {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    val key = find() ?: throw KeyMissingException()
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, sealed, 0, IV_BYTES))
    return cipher.doFinal(sealed, IV_BYTES, sealed.size - IV_BYTES)
  }

  // Null only when the Keystore holds no key. Before Android 12, `getKey` also gives null when the
  // service cannot be reached, where `deleteEntry` throws. Asked for an alias that no key ever has, it
  // deletes nothing and shows that the service answers, so the key is looked up again.
  private fun find(): SecretKey? {
    val store = connect()
    val key = store.getKey(alias, null) ?: if (nullMeansMissing) {
      null
    } else {
      store.deleteEntry(alias + NO_KEY_SUFFIX)
      store.getKey(alias, null)
    }
    return key as SecretKey?
  }

  private companion object {
    const val TRANSFORMATION = "AES/GCM/NoPadding"
    const val IV_BYTES = 12
    const val TAG_BITS = 128
    const val NO_KEY_SUFFIX = "-no-key"
  }
}
