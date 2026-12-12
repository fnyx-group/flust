package org.fnyxgroup.flust.backup

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Seals and opens backup files for JavaScript, which reads the data and writes the file. The
// functions run off the main thread, since a derivation takes 64 MiB and a noticeable time.
class FlustBackupModule : Module() {
  private val cipher by lazy { BackupCipher(Argon2id(Argon2idNative::derive)) }

  override fun definition() =
    ModuleDefinition {
      Name("FlustBackup")

      AsyncFunction("seal") { passphrase: String, plain: ByteArray ->
        derived { cipher.seal(passphrase, plain) }
      }

      // The code of the error tells JavaScript why a file is refused.
      AsyncFunction("open") { passphrase: String, file: ByteArray ->
        try {
          derived { cipher.open(passphrase, file) }
        } catch (refused: UnknownVersionException) {
          throw CodedException("unknown-version", refused.message, null)
        } catch (refused: NotABackupException) {
          throw CodedException("not-a-backup", refused.message, null)
        } catch (refused: WrongPassphraseOrDamagedException) {
          throw CodedException("wrong-passphrase-or-damaged", refused.message, null)
        }
      }
    }

  // OpenSSL refused to derive, for example for want of 64 MiB on a phone short of memory.
  private fun <T> derived(work: () -> T): T =
    try {
      work()
    } catch (failed: Argon2idException) {
      throw CodedException("derivation-failed", failed.message, null)
    }
}
