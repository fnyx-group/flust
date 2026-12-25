package org.fnyxgroup.flust.filter

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

// The filter's settings, which reveal what someone blocks and allows. Encrypted with AES-GCM under
// a key of their own in the Android Keystore, never the database's: the VPN service runs without
// the app and must not touch the database or its key (docs/decisions/0033). Kept in the no-backup
// directory. A file that cannot be read never counts as a filter that is off, and is never
// overwritten with the defaults (FilterSettingsFile).
object FilterConfigStore {
  private const val FILE_NAME = "filter-config"
  private const val KEYSTORE = "AndroidKeyStore"
  private const val KEY_ALIAS = "flust-filter-config"

  private val seal = KeystoreSeal(
    alias = KEY_ALIAS,
    nullMeansMissing = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S,
    connect = { KeyStore.getInstance(KEYSTORE).apply { load(null) } },
    createKey = ::createKey,
  )

  @Volatile private var shared: FilterSettingsFile? = null

  // Every writer runs in this process and goes through this one instance and its lock.
  fun of(context: Context): FilterSettingsFile =
    shared ?: synchronized(this) {
      shared ?: FilterSettingsFile(File(context.applicationContext.noBackupFilesDir, FILE_NAME), seal)
        .also { shared = it }
    }

  private fun createKey(): SecretKey {
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
    generator.init(
      KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build(),
    )
    return generator.generateKey()
  }
}
