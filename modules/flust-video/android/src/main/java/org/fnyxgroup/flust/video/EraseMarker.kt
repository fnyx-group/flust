package org.fnyxgroup.flust.video

import java.io.File
import java.io.FileOutputStream
import java.io.IOException

// An empty file that says an erase of everything has begun and is not finished. It sits next to the
// video folder, never in it. Writing and removing it both wait for the storage, so that a power loss
// neither forgets an erase nor brings a finished one back, over what the person recorded since.
class EraseMarker(
  private val directory: File,
  // Forces the folder's list of files to the storage.
  private val syncDirectory: (File) -> Unit,
) {
  private val file = File(directory, NAME)

  fun write() {
    FileOutputStream(file).use { it.fd.sync() }
    syncDirectory(directory)
  }

  // Throws when the folder cannot be read. Taking that for no marker would open data that should be
  // gone, and taking it for a marker would erase data that should stay.
  fun exists(): Boolean {
    val names = directory.list() ?: throw IOException("The folder of the erase marker cannot be read")
    return NAME in names
  }

  // Removing a marker that is already gone succeeds.
  fun remove() {
    if (!file.delete() && exists()) throw IOException("The erase marker cannot be removed")
    syncDirectory(directory)
  }

  companion object {
    const val NAME = "erase-marker"
  }
}
