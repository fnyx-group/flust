package org.fnyxgroup.flust.backup

import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

// The few operations a backup needs on a document the person chose. Plain Kotlin, so the JVM
// tests cover the write without Android.
interface Documents<D> {
  // False for the empty document the dialog creates, true for a file the person chose to
  // replace, and true when the provider does not say, so a file is never taken for new.
  fun hasContent(document: D): Boolean

  // Replacing must truncate the old content: a shorter backup over a longer one would otherwise
  // keep the old end.
  fun output(
    document: D,
    replacing: Boolean,
  ): OutputStream

  fun input(document: D): InputStream

  fun delete(document: D)
}

class ReadBackDiffersException : IOException("The backup read back differs from the one written")

// Writes the backup, then reads it back and compares, so a write the provider cut or changed is
// known at once. A failure deletes what was written, since it would not open. A file the person
// chose to replace is deleted only once writing to it started, so a failure before leaves the old
// backup as it was.
fun <D> writeVerified(
  documents: Documents<D>,
  document: D,
  file: ByteArray,
) {
  val replacing = documents.hasContent(document)
  val output =
    try {
      documents.output(document, replacing)
    } catch (failed: Exception) {
      if (!replacing) deleteAfter(failed, documents, document)
      throw failed
    }
  try {
    output.use { it.write(file) }
    val back = documents.input(document).use { it.readBytes() }
    // The export is in clear, so the copy read back is cleared once compared.
    try {
      if (!back.contentEquals(file)) throw ReadBackDiffersException()
    } finally {
      back.fill(0)
    }
  } catch (failed: Exception) {
    deleteAfter(failed, documents, document)
    throw failed
  }
}

private fun <D> deleteAfter(
  failed: Exception,
  documents: Documents<D>,
  document: D,
) {
  try {
    documents.delete(document)
  } catch (notDeleted: Exception) {
    failed.addSuppressed(notDeleted)
  }
}

class TooLargeException : IOException("The file is larger than any backup")

// Reads a whole file, up to `limit` bytes. A longer one is refused before it fills the memory.
fun readBounded(
  input: InputStream,
  limit: Int,
): ByteArray {
  val out = java.io.ByteArrayOutputStream()
  val buffer = ByteArray(64 * 1024)
  while (true) {
    val read = input.read(buffer)
    if (read < 0) return out.toByteArray()
    if (out.size() + read > limit) throw TooLargeException()
    out.write(buffer, 0, read)
  }
}
