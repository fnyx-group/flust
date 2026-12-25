package expo.modules.securestore

import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.InvalidKeyException
import java.security.Key
import java.security.KeyStore
import java.util.Base64
import java.util.TreeMap
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec

internal const val DATABASE_ITEM = "key_v1-database-key"
internal const val ERROR_LOG_ITEM = "key_v1-diagnostics-key"

/** As FastXmlSerializer writes it, from Android 7 to 17. */
internal const val HEADER = "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n"

/** Android's KeyPermanentlyInvalidatedException, which the JDK does not have, is an InvalidKeyException. */
internal class InvalidatedException : InvalidKeyException("Key permanently invalidated")

/** What outlives the app: the file of the preferences, and the copy Android keeps during a write. */
internal class Disk(folder: File) {
  val file = File(folder, "SecureStore.xml")
  val copy = File(folder, "SecureStore.xml.bak")
  var readsFail = false
  var writesFail = false
}

/**
 * Android's list of items, as SharedPreferencesImpl keeps it from Android 7 to 17: read from the file
 * once, empty if that fails, changed before the file is, and never written when a change changes nothing.
 */
internal class Preferences(private val disk: Disk) {
  private var list = TreeMap<String, String>()

  init {
    read()
  }

  @Synchronized
  fun read() {
    if (disk.copy.exists()) {
      disk.file.delete()
      disk.copy.renameTo(disk.file)
    }
    val text = if (disk.readsFail || !disk.file.isFile) "" else disk.file.readText()
    list = TreeMap()
    if (text.trimEnd().endsWith("</map>")) {
      Regex("<string name=\"(.+)\">(.*)</string>").findAll(text).forEach { list[it.groupValues[1]] = it.groupValues[2] }
    }
  }

  @Synchronized
  fun isEmpty() = list.isEmpty()

  @Synchronized
  operator fun get(name: String): String? = list[name]

  /** Whether the change reached the disk. */
  @Synchronized
  fun commit(name: String, value: String?): Boolean {
    if (list[name] == value && !disk.copy.exists()) return true
    if (value == null) list.remove(name) else list[name] = value
    if (disk.file.exists() && !disk.copy.exists()) disk.file.renameTo(disk.copy)
    disk.file.delete()
    if (disk.writesFail) return false
    val entries = list.entries.joinToString("") { "    <string name=\"${it.key}\">${it.value}</string>\n" }
    disk.file.writeText(HEADER + if (entries.isEmpty()) "<map />\n" else "<map>\n$entries</map>\n")
    disk.copy.delete()
    return true
  }

  @Synchronized
  fun deleteFile() {
    list = TreeMap()
    disk.file.delete()
    disk.copy.delete()
  }
}

/**
 * Reads, writes and deletes items in the order SecureStoreModule does.
 * `scripts/secure-store-patch.test.ts` checks that the module goes through the same calls. A new one
 * is a new launch.
 */
internal class Store(private val service: Service, private val keystore2: Boolean, private val disk: Disk) {
  private val keyStore = opened(if (keystore2) Keystore2Spi(service) else LegacySpi(service))
  private val preferences = Preferences(disk)

  /** Keys that the cipher refuses, and why. */
  val refused = mutableMapOf<Key, GeneralSecurityException>()

  /** Uses of any key that fail before the Keystore works again. */
  var failingUses = 0
  var generated = 0
  var generating: () -> Unit = {}
  var using: () -> Unit = {}

  private fun generate(): Key {
    generating()
    generated += 1
    return service.generate(ALIAS)
  }

  private fun itemsStored() = !preferences.isEmpty() || !holdsNoItem(disk.file)

  private fun check(erase: Boolean = false) =
    checkReadable(disk.file, preferences::isEmpty, preferences::read, if (erase) preferences::deleteFile else null)

  private fun use(key: Key) {
    using()
    refused[key]?.let { throw it }
    if (failingUses > 0) {
      failingUses -= 1
      throw InvalidKeyException("Keystore operation failed")
    }
  }

  fun write(name: String, value: String) =
    replacingUnusedKey(requireAuthentication = false, ::itemsStored) { newKey ->
      check()
      val key =
        if (newKey || !hasKey(keyStore, ALIAS, itemsStored(), nullMeansMissing = keystore2)) {
          generate()
        } else {
          (keyStore.getEntry(ALIAS, null) as KeyStore.SecretKeyEntry).secretKey
        }
      use(key)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key) }
      val item = Base64.getEncoder().encodeToString(cipher.iv + cipher.doFinal(value.toByteArray()))
      if (!putOrRestore(item, preferences[name]) { preferences.commit(name, it) }) throw IOException("Not saved")
    }

  fun read(name: String): String? {
    check()
    val item = Base64.getDecoder().decode(preferences[name] ?: return null)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, service.keys[ALIAS], GCMParameterSpec(128, item, 0, 12))
    return String(cipher.doFinal(item, 12, item.size - 12))
  }

  fun delete(name: String, erase: Boolean = false) {
    check(erase)
    if (!preferences.commit(name, null)) throw IOException("Not deleted")
  }
}
