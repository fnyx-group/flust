// Runs the backup's plain Kotlin tests on the JVM, without the Android SDK or the native library: the
// format, its encryption and the rules around the derivation, with OpenSSL replaced by a fake.
// scripts/argon2-check.sh checks the derivation itself on a device. CI runs it
// (.github/workflows/ci.yml).
plugins {
  kotlin("jvm") version "2.2.0"
}

repositories {
  mavenCentral()
}

dependencies {
  testImplementation("junit:junit:4.13.2")
}

kotlin {
  sourceSets {
    main {
      kotlin.setSrcDirs(listOf("../android/src/main/java"))
      kotlin.include("**/Argon2id.kt", "**/BackupCipher.kt", "**/BackupFormat.kt", "**/SavedKind.kt", "**/VerifiedWrite.kt")
    }
    test {
      kotlin.setSrcDirs(listOf("../android/src/test/java"))
      resources.setSrcDirs(listOf("../../../test/fixtures"))
    }
  }
}
