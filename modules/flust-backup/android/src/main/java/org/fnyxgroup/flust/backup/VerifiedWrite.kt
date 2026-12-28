package org.fnyxgroup.flust.backup

import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

// The few operations a backup needs on a document the person chose. Plain Kotlin, so the JVM
// tests cover the write without Android.
interface Documents<D> {
  // In bytes: 0 for the empty document the dialog creates, but also, with some providers, for a size
  // they do not know. Null when the provider does not say.
  fun size(document: D): Long?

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

// The write failed once it had begun over a file that was not known to be new: that file is gone too,
// if there was one.
class OlderFileLostException(cause: Exception) : IOException("The write failed over an older file", cause)

// Writes the backup, then reads it back and compares, so a write the provider cut or changed is
// known at once. A failure deletes what was written, since it would not open. A file the person
// chose to replace is deleted only once writing to it started, so a failure before leaves the old
// backup as it was. A failure after tells so, since the older file is lost whether or not what is left
// of it could be deleted.
fun <D> writeVerified(
  documents: Documents<D>,
  document: D,
  file: ByteArray,
) {
  val replacing = !isNew(documents, document)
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
    throw if (replacing) OlderFileLostException(failed) else failed
  }
}

// Whether this is the empty document the dialog creates: the provider says 0, and a read finds nothing.
// Anything less sure counts as a file that was there, so that none is ever taken for new.
private fun <D> isNew(
  documents: Documents<D>,
  document: D,
): Boolean =
  documents.size(document) == 0L &&
    runCatching { documents.input(document).use { it.read() } == -1 }.getOrDefault(false)

// Leaves the place chosen as it was before the dialog: the empty document it created is deleted, and an
// older file, which nothing was written to, stays. False when an empty document may be left, because
// it could not be deleted or nothing confirms that it is one.
fun <D> discardUnwritten(
  documents: Documents<D>,
  document: D,
): Boolean {
  if (isNew(documents, document)) return runCatching { documents.delete(document) }.isSuccess
  val size = documents.size(document)
  return size != null && size != 0L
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
