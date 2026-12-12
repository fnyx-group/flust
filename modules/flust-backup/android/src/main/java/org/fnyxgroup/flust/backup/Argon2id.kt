package org.fnyxgroup.flust.backup

// OpenSSL did not derive the key.
class Argon2idException : IllegalStateException("Argon2id failed")

// The cost of one derivation, which the format version of a backup fixes.
data class Argon2Parameters(val memoryKib: Int, val passes: Int, val lanes: Int)

// Derives the key of a backup from its passphrase with Argon2id version 1.3. The derivation itself
// is OpenSSL's (Argon2idNative); this class holds the rules, so that the JVM tests can check them
// without the native library (docs/decisions/0054-encrypted-backup.md).
class Argon2id(
  // Fills the key and returns true, or returns false. Argon2idNative.derive in the app.
  private val native: (password: ByteArray, salt: ByteArray, memoryKib: Int, passes: Int, lanes: Int, key: ByteArray) -> Boolean,
) {
  // Clears the password once used, whether the derivation succeeds or not: the caller hands it
  // over and must not keep another copy.
  fun derive(password: ByteArray, salt: ByteArray, parameters: Argon2Parameters): ByteArray {
    try {
      require(salt.size == SALT_BYTES) { "The salt is not 16 bytes long" }
      val key = ByteArray(KEY_BYTES)
      val derived = native(password, salt, parameters.memoryKib, parameters.passes, parameters.lanes, key)
      if (!derived) {
        key.fill(0)
        throw Argon2idException()
      }
      return key
    } finally {
      password.fill(0)
    }
  }

  companion object {
    const val SALT_BYTES = 16
    const val KEY_BYTES = 32

    // The second recommended option of RFC 9106: 64 MiB, 3 passes, 4 lanes.
    val BACKUP_V1 = Argon2Parameters(memoryKib = 64 * 1024, passes = 3, lanes = 4)
  }
}
