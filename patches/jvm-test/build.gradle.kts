// Runs what patches/expo-secure-store@58.0.4.patch adds on the JVM, the key lookup and the
// replacement of a key that nothing depends on, without the Android SDK: they use only the JDK. It
// reads the installed package, so it does not compile when the patch is not applied. CI runs it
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
      kotlin.setSrcDirs(listOf("../../node_modules/expo-secure-store/android/src/main/java"))
      kotlin.include("**/KeyLookup.kt", "**/KeyReplacement.kt")
    }
    test {
      kotlin.setSrcDirs(listOf("src/test/java"))
    }
  }
}
