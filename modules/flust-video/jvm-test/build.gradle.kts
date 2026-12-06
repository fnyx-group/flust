// Runs the video format's plain Kotlin tests on the JVM, without the Android SDK: the chunks, their
// encryption, the recovery of a recording cut short and the folder of the videos use only the JDK. CI runs it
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
      kotlin.include(
        "**/ChunkReader.kt",
        "**/ChunkSource.kt",
        "**/ChunkWriter.kt",
        "**/EraseMarker.kt",
        "**/VideoCipher.kt",
        "**/VideoFiles.kt",
        "**/VideoFormat.kt",
        "**/VideoRecovery.kt",
      )
    }
    test {
      kotlin.setSrcDirs(listOf("../android/src/test/java"))
      resources.setSrcDirs(listOf("../../../test/fixtures"))
    }
  }
}
