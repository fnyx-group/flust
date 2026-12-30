// Runs the module's plain Kotlin tests on the JVM, without the Android SDK: the order in which the
// launcher entries are switched, how their state is read, and what becomes of a tap on the action of
// the icon. CI runs it (.github/workflows/ci.yml).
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
      kotlin.include("**/LauncherIdentity.kt", "**/IconTap.kt")
    }
    test {
      kotlin.setSrcDirs(listOf("../android/src/test/java"))
    }
  }
}
