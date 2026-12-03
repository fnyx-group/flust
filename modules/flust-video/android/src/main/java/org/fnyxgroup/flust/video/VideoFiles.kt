package org.fnyxgroup.flust.video

import java.io.File
import java.io.IOException

// The folder of the video files, each named after the identifier of its video.
class VideoFiles(private val directory: File) {
  // Throws when the folder cannot be read, and never takes that for an empty folder: every video
  // would then be shown as missing. The folder is created first, so it can always be listed.
  fun list(): List<String> {
    if (!directory.isDirectory && !directory.mkdirs()) throw IOException("The video folder cannot be created")
    return directory.list()?.sorted() ?: throw IOException("The video folder cannot be read")
  }

  // Deleting a file that is already gone succeeds.
  fun delete(name: String) {
    require(name.isNotEmpty() && name != "." && name != ".." && '/' !in name) { "Not the name of a file in the folder" }
    val file = File(directory, name)
    if (!file.delete() && file.exists()) throw IOException("The video file cannot be deleted")
  }
}
