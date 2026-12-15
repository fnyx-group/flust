import ExpoModulesCore

// iOS has no video journal: the module holds only the erase marker, under the same names as on
// Android, so that both platforms share one adapter (docs/decisions/0053-video-journal-encryption.md).
public class FlustVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FlustVideo")

    AsyncFunction("writeEraseMarker") {
      try EraseMarker.inApplicationSupport(creating: true).write()
    }

    AsyncFunction("eraseMarkerExists") { () -> Bool in
      try EraseMarker.inApplicationSupport(creating: false).exists()
    }

    AsyncFunction("removeEraseMarker") {
      try EraseMarker.inApplicationSupport(creating: false).remove()
    }
  }
}
