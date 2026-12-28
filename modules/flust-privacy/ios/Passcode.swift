import LocalAuthentication

// Whether iOS says that the phone has no passcode. It can refuse to ask for other reasons, such as a
// passing error, and the lock must not open for those (docs/decisions/0023-app-lock.md).
enum Passcode {
  static func isNotSet(_ context: LAContext = LAContext()) -> Bool {
    var error: NSError?
    guard !context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error), let error else {
      return false
    }
    return error.domain == LAError.errorDomain && error.code == LAError.Code.passcodeNotSet.rawValue
  }
}
