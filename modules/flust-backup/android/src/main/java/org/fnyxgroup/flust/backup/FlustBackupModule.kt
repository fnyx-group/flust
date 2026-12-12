package org.fnyxgroup.flust.backup

import android.net.Uri
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// Seals and opens backup files for JavaScript, which reads the data, and saves the sealed file
// where the person chooses. The functions run off the main thread, since a derivation takes 64 MiB
// and a noticeable time.
class FlustBackupModule : Module() {
  private val cipher by lazy { BackupCipher(Argon2id(Argon2idNative::derive)) }
  private lateinit var createDocument: AppContextActivityResultLauncher<CreateBackupRequest, Uri?>

  override fun definition() =
    ModuleDefinition {
      Name("FlustBackup")

      RegisterActivityContracts {
        createDocument = registerForActivityResult(CreateBackupContract())
      }

      // The clear content is cleared here too once sealed: this copy is the module's own.
      AsyncFunction("seal") { passphrase: String, plain: ByteArray ->
        try {
          derived { cipher.seal(passphrase, plain) }
        } finally {
          plain.fill(0)
        }
      }

      // Asks where to save with the system's dialog, writes the sealed file and reads it back.
      // saved is false when the person closes the dialog, and nothing is created then. name is
      // the one the provider shows, or null when it shows none.
      // The resolver comes first, so a lost context fails before the dialog creates anything.
      AsyncFunction("saveAs") Coroutine { name: String, file: ByteArray ->
        val resolver = appContext.reactContext?.contentResolver ?: throw Exceptions.ReactContextLost()
        val document = createDocument.launch(CreateBackupRequest(name))
        if (document == null) {
          mapOf("saved" to false, "name" to null)
        } else {
          val documents = ContentDocuments(resolver)
          withContext(Dispatchers.IO) {
            writeVerified(documents, document, file)
            mapOf("saved" to true, "name" to runCatching { documents.displayName(document) }.getOrNull())
          }
        }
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
