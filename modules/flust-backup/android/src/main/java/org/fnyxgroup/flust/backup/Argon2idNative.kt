package org.fnyxgroup.flust.backup

// src/main/cpp/argon2id_jni.c, linked to the libcrypto.so that the app ships for SQLCipher.
internal object Argon2idNative {
  init {
    System.loadLibrary("flustargon2id")
  }

  // Fills the key and returns true, or returns false and leaves it as it was. Runs on one thread.
  external fun derive(
    password: ByteArray,
    salt: ByteArray,
    memoryKib: Int,
    passes: Int,
    lanes: Int,
    key: ByteArray,
  ): Boolean
}
