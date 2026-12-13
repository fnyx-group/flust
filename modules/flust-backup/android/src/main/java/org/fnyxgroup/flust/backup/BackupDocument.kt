package org.fnyxgroup.flust.backup

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import java.io.IOException
import java.io.Serializable

data class CreateBackupRequest(
  val name: String,
  val kind: SavedKind = SavedKind.BACKUP,
) : Serializable

// The system's "save as" dialog. It grants flust this one document and nothing else: no folder,
// and no persisted access, since flust takes none.
class CreateBackupContract : AppContextActivityResultContract<CreateBackupRequest, Uri?> {
  override fun createIntent(
    context: Context,
    input: CreateBackupRequest,
  ): Intent =
    Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = input.kind.mimeType
      putExtra(Intent.EXTRA_TITLE, input.name)
    }

  // Null when the person closes the dialog.
  override fun parseResult(
    input: CreateBackupRequest,
    resultCode: Int,
    intent: Intent?,
  ): Uri? = if (resultCode == Activity.RESULT_OK) intent?.data else null
}

// The system's "open" dialog, for a backup to restore. It grants flust that one file and nothing
// else, and flust takes no persisted access. Backups have no MIME type of their own, so every file
// shows.
class OpenBackupContract : AppContextActivityResultContract<OpenBackupRequest, Uri?> {
  override fun createIntent(
    context: Context,
    input: OpenBackupRequest,
  ): Intent =
    Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
    }

  // Null when the person closes the dialog.
  override fun parseResult(
    input: OpenBackupRequest,
    resultCode: Int,
    intent: Intent?,
  ): Uri? = if (resultCode == Activity.RESULT_OK) intent?.data else null
}

// The dialog needs no input. A class, since the contract's input must be serializable.
class OpenBackupRequest : Serializable

class ContentDocuments(
  private val resolver: ContentResolver,
) : Documents<Uri> {
  override fun hasContent(document: Uri): Boolean =
    runCatching {
      resolver.query(document, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { row ->
        !row.moveToFirst() || row.isNull(0) || row.getLong(0) > 0
      }
    }.getOrNull() ?: true

  // "w" for the empty document the dialog created, which every provider supports. "wt" to replace
  // a file, since some providers do not truncate on "w".
  override fun output(
    document: Uri,
    replacing: Boolean,
  ) = resolver.openOutputStream(document, if (replacing) "wt" else "w") ?: throw IOException("No output for the backup")

  override fun input(document: Uri) = resolver.openInputStream(document) ?: throw IOException("No input for the backup")

  override fun delete(document: Uri) {
    if (!DocumentsContract.deleteDocument(resolver, document)) throw IOException("The backup was not deleted")
  }

  // The name the provider shows, which it may have numbered. Null when it gives none.
  fun displayName(document: Uri): String? =
    resolver.query(document, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { row ->
      if (row.moveToFirst() && !row.isNull(0)) row.getString(0) else null
    }
}
