package org.fnyxgroup.flust.backup

// What the dialog saves: an encrypted backup or the readable export. The kind gives the type of
// the file, so that the folder's provider shows the export as the JSON file it is.
enum class SavedKind(
  val mimeType: String,
) {
  BACKUP("application/octet-stream"),
  EXPORT("application/json"),
  ;

  companion object {
    fun of(kind: String): SavedKind =
      when (kind) {
        "backup" -> BACKUP
        "export" -> EXPORT
        else -> throw IllegalArgumentException("Unknown kind of file $kind")
      }
  }
}
