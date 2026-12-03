package org.fnyxgroup.flust.video

import android.content.Context
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class FlustVideoModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()

  // Android never copies noBackupFilesDir to another phone or to the cloud.
  private val files: VideoFiles
    get() = VideoFiles(File(context.noBackupFilesDir, "videos"))

  private val eraseMarker: EraseMarker
    get() = EraseMarker(context.noBackupFilesDir, ::syncDirectory)

  override fun definition() = ModuleDefinition {
    Name("FlustVideo")

    AsyncFunction("listFiles") {
      files.list()
    }

    AsyncFunction("deleteFile") { name: String ->
      files.delete(name)
    }

    AsyncFunction("writeEraseMarker") {
      eraseMarker.write()
    }

    AsyncFunction("eraseMarkerExists") {
      eraseMarker.exists()
    }

    AsyncFunction("removeEraseMarker") {
      eraseMarker.remove()
    }
  }

  private fun syncDirectory(directory: File) {
    val descriptor = Os.open(directory.path, OsConstants.O_RDONLY, 0)
    try {
      Os.fsync(descriptor)
    } catch (error: ErrnoException) {
      // The file system cannot sync a folder. Failing then would never let an erase end.
      if (error.errno != OsConstants.EINVAL) throw error
    } finally {
      Os.close(descriptor)
    }
  }
}
