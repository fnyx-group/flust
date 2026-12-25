package org.fnyxgroup.flust.filter

import java.io.File
import java.io.FileOutputStream
import java.security.GeneralSecurityException
import javax.crypto.AEADBadTagException

// How the settings file is sealed, with AES-GCM: the Android Keystore in the app
// (KeystoreSeal), a key of the JDK in the tests. Both throw when the key cannot be used.
interface SettingsSeal {
  fun seal(plain: ByteArray): ByteArray

  // Replaces the key: what the previous one sealed can never be opened again.
  fun sealWithNewKey(plain: ByteArray): ByteArray

  // Throws KeyMissingException when there is no key any more, and AEADBadTagException when the file is
  // damaged or another key sealed it.
  fun open(sealed: ByteArray): ByteArray
}

// A read of the settings. A failed read gives the defaults, which say nothing of what the person
// chose: they are never saved, nor shown as a filter that is off. `lost`: the file can never be
// read again, since it is damaged or its key is gone. Any other failure may pass, or never do, such
// as a key that the phone refuses to use: flust cannot tell.
data class ConfigRead(val config: FilterConfig, val failed: Boolean, val lost: Boolean = false) {
  // Nothing says that the filter is off when its settings cannot be read.
  val mayBeOn: Boolean
    get() = failed || config.enabled
}

// What the app can say of the settings: null for what flust does not know.
data class KnownSettings(val enabled: Boolean?, val youtubeStrict: Boolean?)

// `tunnel`: the settings the running tunnel filters with, a fact when the file cannot be read. While
// it runs, the filter is on even if the file says off, as when the choice is not saved yet, unless it
// was just turned off and its stop is on its way.
fun ConfigRead.known(tunnel: FilterConfig?, turnedOff: Boolean): KnownSettings {
  val level = (if (failed) tunnel else config)?.youtube
  return KnownSettings(
    enabled = if (tunnel != null && !turnedOff) true else config.enabled.takeUnless { failed },
    youtubeStrict = level?.let { it == YouTubeLevel.STRICT },
  )
}

// The settings file. Every read, change and write holds one lock, so that a writer on one thread
// never undoes the change of a writer on another: the module's queue, the service and the jobs on
// the main thread. One instance per file and per process.
//
// The settings are opened once and kept in memory: the app reads them with the status every two
// seconds, on the JavaScript thread. A failed read is not kept, so a passing error does not last
// for the life of the process.
class FilterSettingsFile(private val file: File, private val seal: SettingsSeal) {
  private val lock = Any()
  private var cached: FilterConfig? = null

  // The filter was turned off in this process, and nobody asked for it since. Written under the lock.
  @Volatile var turnedOff = false
    private set

  // It could not be saved: every read of the file says off meanwhile, and tries to save it.
  private var unsavedOff = false

  fun read(): ConfigRead = synchronized(lock) { readLocked() }

  // Null when the read failed: then nothing is written. Only settings that are lost can be
  // replaced, from `whenLost`, by a writer that gives it. `turnsOff`: the person turns the filter off.
  fun update(
    whenLost: FilterConfig? = null,
    turnsOff: Boolean = false,
    change: (FilterConfig) -> FilterConfig,
  ): FilterConfig? = synchronized(lock) {
    val read = readLocked()
    val current = (if (read.failed) whenLost.takeIf { read.lost } else read.config) ?: return null
    val next = change(current)
    if (read.failed || next != current) write(next)
    turnedOff = !next.enabled && (turnedOff || turnsOff)
    if (next.enabled) unsavedOff = false
    next
  }

  // The filter is turned off and its file cannot say so. Under the lock, so that no read saves
  // an off whose stop throws.
  fun stopUnsaved(stop: () -> Unit) = synchronized(lock) {
    stop()
    turnedOff = true
    unsavedOff = true
  }

  // The filter is asked for again, or its stop could not be sent.
  fun forgetOff() = synchronized(lock) {
    turnedOff = false
    unsavedOff = false
  }

  private fun readLocked(): ConfigRead {
    val read = openLocked()
    if (!unsavedOff || read.failed) return read
    val off = read.config.copy(enabled = false)
    try {
      if (off != read.config) write(off)
      unsavedOff = false
    } catch (error: Exception) {
      // Tried again at the next read.
    }
    return ConfigRead(off, failed = false)
  }

  private fun openLocked(): ConfigRead {
    cached?.let { return ConfigRead(it, failed = false) }
    if (!file.exists()) {
      if (!isAbsent()) return ConfigRead(FilterConfig(), failed = true)
      return ConfigRead(FilterConfig().also { cached = it }, failed = false)
    }
    return try {
      val sealed = file.readBytes()
      if (sealed.size < SEAL_BYTES) throw AEADBadTagException("Too short to be sealed")
      val config = FilterConfig.decode(String(seal.open(sealed), Charsets.UTF_8))
      cached = config
      ConfigRead(config, failed = false)
    } catch (error: Exception) {
      val lost = error is AEADBadTagException || error is KeyMissingException
      ConfigRead(FilterConfig(), failed = true, lost = lost)
    }
  }

  // `exists` also says no when the file cannot be examined, and a folder that fails halfway through its
  // listing gives a short one. There is no file only when both say so.
  private fun isAbsent(): Boolean = !file.exists() && file.parentFile?.list()?.contains(file.name) == false

  // A write that fails leaves the file as it was, and so the settings in memory.
  private fun write(config: FilterConfig) {
    val sealed = sealLocked(config.encode().toByteArray(Charsets.UTF_8))
    val temporary = File.createTempFile(file.name, ".tmp", file.parentFile)
    try {
      FileOutputStream(temporary).use { stream ->
        stream.write(sealed)
        stream.fd.sync()
      }
      if (!temporary.renameTo(file)) throw IllegalStateException("Cannot save the filter settings")
      cached = config
    } finally {
      temporary.delete()
    }
  }

  // A key that no file depends on is replaced, once: broken for good, it would fail every write, and
  // if the error was a passing one, nothing is lost with it. A file that is there keeps its key, even
  // when its settings are lost.
  private fun sealLocked(plain: ByteArray): ByteArray = try {
    seal.seal(plain)
  } catch (error: GeneralSecurityException) {
    if (!isAbsent()) throw error
    seal.sealWithNewKey(plain)
  }

  private companion object {
    // The IV and the tag of AES-GCM.
    const val SEAL_BYTES = 12 + 16
  }
}

// What each writer changes. Null when the read failed and nothing was written. What the person
// does in the app also replaces settings that are lost, starting from the strongest ones: without
// that, the filter could never be turned on again, nor off when always-on runs it.

// Turning the filter on, or changing its YouTube level, from the app. A null level keeps the one
// stored: the app does not know it. New notification words that cannot be used keep the ones
// stored before.
fun FilterSettingsFile.turnOn(youtube: YouTubeLevel?, notification: NotificationText?): FilterConfig? =
  update(whenLost = FilterConfig.STRONGEST) { current ->
    FilterConfig(
      enabled = true,
      youtube = youtube ?: current.youtube,
      notification = notification ?: current.notification,
    )
  }

// After the delay, from the app: turns the filter off, then asks the tunnel to stop. When that
// request throws, the filter is turned back on before the error goes up, so the setting never
// says off while the tunnel runs, and the app reports a stop that failed.
fun FilterSettingsFile.turnOffAndStop(stop: () -> Unit): FilterConfig? {
  var wasEnabled = false
  val off = update(whenLost = FilterConfig.STRONGEST, turnsOff = true) { current ->
    wasEnabled = current.enabled
    current.copy(enabled = false)
  } ?: return null
  try {
    stop()
  } catch (refused: Exception) {
    if (wasEnabled) {
      try {
        update { it.copy(enabled = true) }
      } catch (unsaved: Exception) {
        refused.addSuppressed(unsaved)
      }
    }
    forgetOff()
    throw refused
  }
  return off
}

// How a start asked by the person ends. UNSAVED: the settings cannot be read, so nothing is written,
// and the filter runs with the strongest ones (RequestedStart).
enum class AskedStart { SAVED, UNSAVED, REFUSED }

// Some failures never pass: without a start that saves nothing, the filter could never be turned on
// again. The moderate level, which the app asks for once the wait is over, cannot be kept then, and
// is refused rather than said to apply.
fun FilterSettingsFile.askToTurnOn(youtube: YouTubeLevel?, notification: NotificationText?): AskedStart {
  val saved = try {
    turnOn(youtube, notification)
  } catch (unsaved: Exception) {
    if (!read().failed) throw unsaved
    null
  }
  return when {
    saved != null -> AskedStart.SAVED
    youtube == YouTubeLevel.MODERATE -> AskedStart.REFUSED
    else -> AskedStart.UNSAVED
  }
}

// After the delay too: a tunnel that runs is stopped even when nothing can be saved, as with settings
// that cannot be read or a key that no longer seals, or it could never be turned off. The file may
// still say on, so the off is remembered: otherwise the restart jobs would undo it. It is saved at the
// first write that works. With no tunnel, false when the settings cannot be read, and any other error
// goes up. With one, only a stop that throws twice does.
fun FilterSettingsFile.askToTurnOff(running: Boolean, stop: () -> Unit): Boolean {
  try {
    if (turnOffAndStop(stop) != null) return true
  } catch (error: Exception) {
    if (!running) throw error
  }
  if (running) stopUnsaved(stop)
  return running
}

fun FilterSettingsFile.describe(text: NotificationText): FilterConfig? = update { it.copy(notification = text) }
