import Foundation

// argon2id.c, built in the pod with the reference code copied into argon2/, whose header is the
// pod's only public one (docs/decisions/0062-ios-argon2id.md). Android's Argon2idNative.kt.
enum Argon2idNative {
  // Fills the key and returns true, or returns false and leaves it cleared. Runs on the calling
  // thread, since the code is built without threads.
  static func derive(
    password: [UInt8], salt: [UInt8], memoryKib: Int, passes: Int, lanes: Int,
    key: inout [UInt8]
  ) -> Bool {
    guard let memory = UInt32(exactly: memoryKib), let passes = UInt32(exactly: passes),
      let lanes = UInt32(exactly: lanes)
    else { return false }
    let length = key.count
    return password.withUnsafeBufferPointer { password in
      salt.withUnsafeBufferPointer { salt in
        key.withUnsafeMutableBufferPointer { key in
          flust_argon2id(
            password.baseAddress, password.count, salt.baseAddress, salt.count, nil, 0, nil, 0,
            memory, passes, lanes, 1, key.baseAddress, length) == 1
        }
      }
    }
  }
}
