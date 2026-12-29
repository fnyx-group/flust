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
  private lateinit var openDocument: AppContextActivityResultLauncher<OpenBackupRequest, Uri?>

  // Where the export goes, from its dialog until it is written or given up.
  @Volatile private var chosen: Uri? = null

  override fun definition() =
    ModuleDefinition {
      Name("FlustBackup")

      RegisterActivityContracts {
        createDocument = registerForActivityResult(CreateBackupContract())
        openDocument = registerForActivityResult(OpenBackupContract())
      }

      // Asks for a backup with the system's dialog and reads it whole. Null when the person closes
      // the dialog. A file over maxBytes, the largest backup flust saves, is refused with "too-large",
      // and one there is no memory to read with "out-of-memory".
      AsyncFunction("pickBackup") Coroutine { maxBytes: Int -> pickBackup(maxBytes) }

      // The clear content is cleared here too once sealed: this copy is the module's own.
      AsyncFunction("seal") { passphrase: String, plain: ByteArray ->
        try {
          derived { cipher.seal(passphrase, plain) }
        } finally {
          plain.fill(0)
        }
      }

      // Asks where to save with the system's dialog, writes the file and reads it back. saved is
      // false when the person closes the dialog, and nothing is created then. name is the one the
      // provider shows, or null when it shows none.
      // The kind and the resolver come first, so a wrong kind or a lost context fails before the
      // dialog creates anything.
      // The bytes are this module's own copy, cleared however it ends.
      // A write that fails over an older file is told with "older-file-lost".
      AsyncFunction("saveAs") Coroutine { name: String, file: ByteArray, kind: String ->
        try {
          val saved = SavedKind.of(kind)
          val resolver = appContext.reactContext?.contentResolver ?: throw Exceptions.ReactContextLost()
          val document = createDocument.launch(CreateBackupRequest(name, saved))
          if (document == null) {
            mapOf("saved" to false, "name" to null)
          } else {
            write(ContentDocuments(resolver), document, file)
          }
        } finally {
          file.fill(0)
        }
      }

      // The readable export, in clear, is saved in two steps: the lock decides between the dialog and
      // the write, once flust is back in front (docs/decisions/0055-readable-export.md). False when
      // the person closes the dialog. The system may then have created an empty document, which
      // writeExport fills or discardExport deletes.
      AsyncFunction("chooseExport") Coroutine { name: String ->
        chosen = createDocument.launch(CreateBackupRequest(name, SavedKind.EXPORT))
        chosen != null
      }

      // As saveAs once its dialog has closed. The bytes are cleared however it ends.
      AsyncFunction("writeExport") Coroutine { file: ByteArray ->
        try {
          write(chosenDocuments(), takeChosen(), file)
        } finally {
          file.fill(0)
        }
      }

      // False when an empty document may be left.
      AsyncFunction("discardExport") Coroutine ::discardExport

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
        } catch (outOfMemory: OutOfMemoryError) {
          throw shortOfMemory(outOfMemory)
        }
      }
    }

  private fun chosenDocuments() =
    ContentDocuments(appContext.reactContext?.contentResolver ?: throw Exceptions.ReactContextLost())

  // Once only, so that nothing is written twice or to a place given up.
  private fun takeChosen(): Uri {
    val document = chosen ?: throw CodedException("nothing-chosen", "No place was chosen for the export", null)
    chosen = null
    return document
  }

  private suspend fun discardExport(): Boolean {
    val documents = chosenDocuments()
    val document = takeChosen()
    return withContext(Dispatchers.IO) { discardUnwritten(documents, document) }
  }

  private suspend fun write(
    documents: ContentDocuments,
    document: Uri,
    file: ByteArray,
  ): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      try {
        writeVerified(documents, document, file)
      } catch (lost: OlderFileLostException) {
        throw CodedException("older-file-lost", lost.message, lost.cause)
      }
      mapOf("saved" to true, "name" to runCatching { documents.displayName(document) }.getOrNull())
    }

  private suspend fun pickBackup(maxBytes: Int): ByteArray? {
    val resolver = appContext.reactContext?.contentResolver ?: throw Exceptions.ReactContextLost()
    val document = openDocument.launch(OpenBackupRequest()) ?: return null
    return withContext(Dispatchers.IO) {
      val input = resolver.openInputStream(document) ?: throw CodedException("unreadable", "No input for the file", null)
      try {
        input.use { readBounded(it, maxBytes) }
      } catch (tooLarge: TooLargeException) {
        throw CodedException("too-large", tooLarge.message, null)
      } catch (outOfMemory: OutOfMemoryError) {
        throw shortOfMemory(outOfMemory)
      }
    }
  }

  // It says nothing of the file, which may be a good backup.
  private fun shortOfMemory(error: OutOfMemoryError) = CodedException("out-of-memory", error.message, null)

  // OpenSSL refused to derive, for example for want of 64 MiB on a phone short of memory.
  private fun <T> derived(work: () -> T): T =
    try {
      work()
    } catch (failed: Argon2idException) {
      throw CodedException("derivation-failed", failed.message, null)
    }
}
