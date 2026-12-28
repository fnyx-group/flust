package org.fnyxgroup.flust.filter

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class FilterSettingsFileTest {
  private val folder = Files.createTempDirectory("filter-settings").toFile()
  private val file = File(folder, "filter-config")
  private val seal = TestSeal()

  @After
  fun removeFolder() {
    folder.deleteRecursively()
  }

  private val strict = FilterConfig(enabled = true, youtube = YouTubeLevel.STRICT, exceptions = setOf("example.org"))

  // A settings file written by an earlier process, so that the next read opens it.
  private fun stored(config: FilterConfig): FilterSettingsFile {
    FilterSettingsFile(file, seal).update { config }
    return FilterSettingsFile(file, seal)
  }

  @Test
  fun readsWhatItWrote() {
    val settings = stored(strict)

    assertEquals(ConfigRead(strict, failed = false), settings.read())
  }

  @Test
  fun readsTheDefaultsWithoutAFile() {
    assertEquals(ConfigRead(FilterConfig(), failed = false), FilterSettingsFile(file, seal).read())
  }

  @Test
  fun neverSavesAFailedRead() {
    val settings = stored(strict)
    val before = file.readBytes()
    seal.broken = true

    assertEquals(ConfigRead(FilterConfig(), failed = true), settings.read())
    assertNull(settings.update { it.copy(enabled = false) })
    var stopped = false
    assertNull(settings.turnOffAndStop { stopped = true })
    assertFalse(stopped)
    assertNull(settings.turnOn(YouTubeLevel.MODERATE, null))
    assertArrayEquals(before, file.readBytes())

    seal.broken = false
    assertEquals(strict, settings.read().config)
  }

  @Test
  fun leavesTheFileUntouchedWhenDescribedAfterAFailedRead() {
    val settings = stored(strict)
    val before = file.readBytes()
    val modified = file.lastModified()
    seal.broken = true

    assertNull(settings.describe(words("Background service", "Running in the background")))
    assertArrayEquals(before, file.readBytes())
    assertEquals(modified, file.lastModified())
    assertEquals(listOf("filter-config"), folder.list()?.toList())
  }

  @Test
  fun describesWithoutTouchingTheOtherSettings() {
    val english = words("Background service", "Running in the background")

    assertEquals(strict.copy(notification = english), stored(strict).describe(english))
    assertEquals(strict.copy(notification = english), FilterSettingsFile(file, seal).read().config)
  }

  @Test
  fun keepsTheStoredWordsWhenAStartGivesNone() {
    val english = words("Background service", "Running in the background")
    val settings = stored(FilterConfig(notification = english))

    assertEquals(FilterConfig(enabled = true, notification = english), settings.turnOn(YouTubeLevel.MODERATE, null))
  }

  @Test
  fun keepsTheChangeOfEachOfTwoConcurrentWriters() {
    val settings = stored(FilterConfig(enabled = true))
    val writes = 100
    val ready = CountDownLatch(2)
    val go = CountDownLatch(1)
    val pool = Executors.newFixedThreadPool(2)
    val writers = listOf("a", "b").map { writer ->
      pool.submit {
        ready.countDown()
        go.await()
        repeat(writes) { index -> settings.update { it.copy(exceptions = it.exceptions + "$writer$index.example.org") } }
      }
    }
    ready.await()
    go.countDown()
    writers.forEach { it.get(30, TimeUnit.SECONDS) }
    pool.shutdown()

    val expected = listOf("a", "b").flatMap { writer -> List(writes) { "$writer$it.example.org" } }.toSet()
    assertEquals(expected, settings.read().config.exceptions)
    assertEquals(expected, FilterSettingsFile(file, seal).read().config.exceptions)
  }

  @Test
  fun turnsTheFilterOffBeforeTheStop() {
    val settings = stored(strict)
    var enabledAtStop: Boolean? = null

    assertEquals(strict.copy(enabled = false), settings.turnOffAndStop { enabledAtStop = settings.read().config.enabled })
    assertEquals(false, enabledAtStop)
    assertFalse(FilterSettingsFile(file, seal).read().config.enabled)
  }

  // The stop request could not be sent: the tunnel runs on, so the setting must say on.
  @Test
  fun turnsTheFilterBackOnWhenTheStopThrows() {
    val settings = stored(strict)
    val refused = IllegalStateException("Not allowed to start service")

    val thrown = assertThrows(IllegalStateException::class.java) { settings.turnOffAndStop { throw refused } }

    assertSame(refused, thrown)
    assertEquals(strict, settings.read().config)
    assertEquals(strict, FilterSettingsFile(file, seal).read().config)
  }

  @Test
  fun leavesAFilterThatWasOffOffWhenTheStopThrows() {
    val settings = stored(strict.copy(enabled = false))

    assertThrows(IllegalStateException::class.java) { settings.turnOffAndStop { throw IllegalStateException() } }

    assertFalse(settings.read().config.enabled)
  }

  @Test
  fun keepsTheStopErrorWhenTheFilterCannotBeTurnedBackOn() {
    val settings = stored(strict)

    val thrown = assertThrows(IllegalStateException::class.java) {
      settings.turnOffAndStop {
        seal.broken = true
        throw IllegalStateException("Not allowed to start service")
      }
    }

    assertEquals("Not allowed to start service", thrown.message)
    assertEquals(1, thrown.suppressed.size)
  }

  @Test
  fun tellsAFailureThatMayPassFromAFileThatIsLost() {
    val settings = stored(strict)
    seal.broken = true
    assertEquals(ConfigRead(FilterConfig(), failed = true, lost = false), settings.read())
    seal.broken = false

    val lost = ConfigRead(FilterConfig(), failed = true, lost = true)
    val sealed = file.readBytes()
    file.writeBytes(sealed.copyOf().also { it[20] = (it[20] + 1).toByte() })
    assertEquals(lost, settings.read())
    for (size in listOf(0, 5, 27, sealed.size - 1)) {
      file.writeBytes(sealed.copyOf(size))
      assertEquals("$size bytes", lost, settings.read())
    }
    file.writeBytes(sealed)
    assertEquals(lost, FilterSettingsFile(file, TestSeal()).read())
    assertEquals(strict, settings.read().config)
  }

  // The app showed a filter whose settings could not be read as off, and dropped the request to
  // turn it off.
  @Test
  fun saysNothingOfSettingsItCannotReadButWhatTheTunnelTells() {
    val failed = ConfigRead(FilterConfig(), failed = true)

    assertEquals(KnownSettings(enabled = null, youtubeStrict = null), failed.known(tunnel = null, turnedOff = false))
    assertEquals(KnownSettings(enabled = true, youtubeStrict = true), failed.known(tunnel = strict, turnedOff = false))
    assertEquals(
      KnownSettings(enabled = true, youtubeStrict = false),
      failed.known(tunnel = strict.copy(youtube = YouTubeLevel.MODERATE), turnedOff = false),
    )
    assertTrue(failed.mayBeOn)
  }

  // The screen reads the settings before the service does: it said off while the tunnel filtered.
  @Test
  fun saysOnWhileATunnelRunsUnlessTheFilterWasTurnedOff() {
    val off = ConfigRead(FilterConfig(), failed = false)

    assertEquals(KnownSettings(enabled = false, youtubeStrict = false), off.known(tunnel = null, turnedOff = false))
    assertEquals(KnownSettings(enabled = true, youtubeStrict = false), off.known(tunnel = strict, turnedOff = false))
    assertEquals(KnownSettings(enabled = false, youtubeStrict = false), off.known(tunnel = strict, turnedOff = true))
    assertFalse(off.mayBeOn)
    assertTrue(ConfigRead(strict, failed = false).mayBeOn)
  }

  private fun lose() = file.writeBytes(ByteArray(64))

  @Test
  fun turnsOnOverLostSettingsWithTheStrongestLevel() {
    val settings = stored(strict)
    lose()

    assertEquals(FilterConfig.STRONGEST, settings.turnOn(youtube = null, notification = null))
    assertEquals(ConfigRead(FilterConfig.STRONGEST, failed = false), FilterSettingsFile(file, seal).read())
  }

  // Both come after the wait, so they apply: a tunnel that always-on runs can be weakened then.
  @Test
  fun appliesAConfirmedRequestOverLostSettings() {
    val settings = stored(strict)
    lose()
    assertEquals(YouTubeLevel.MODERATE, settings.turnOn(YouTubeLevel.MODERATE, null)?.youtube)

    lose()
    var stopped = false
    val lost = FilterSettingsFile(file, seal)
    assertEquals(false, lost.turnOffAndStop { stopped = true }?.enabled)
    assertTrue(stopped)
    assertFalse(FilterSettingsFile(file, seal).read().failed)
  }

  @Test
  fun leavesLostSettingsAloneWithoutTheActionOfThePerson() {
    val settings = stored(strict)
    lose()
    val before = file.readBytes()

    assertNull(settings.describe(words("Background service", "Running in the background")))
    assertArrayEquals(before, file.readBytes())
  }

  @Test
  fun keepsTheStoredLevelWhenTheAppDoesNotKnowIt() {
    for (level in YouTubeLevel.entries) {
      assertEquals(level, stored(FilterConfig(youtube = level)).turnOn(youtube = null, notification = null)?.youtube)
    }
  }

  @Test
  fun keepsTheSettingsInMemoryWhenAWriteFails() {
    val settings = stored(strict)
    settings.read()
    seal.broken = true

    assertThrows(IllegalStateException::class.java) { settings.turnOn(YouTubeLevel.MODERATE, null) }
    assertEquals(ConfigRead(strict, failed = false), settings.read())
  }

  // `exists` answers no for a file that cannot be examined, which read as a new install. Here the
  // folder is a link that loops, so neither the file nor the folder can be read.
  @Test
  fun takesAFileThatCannotBeExaminedForAFailedRead() {
    val link = File(folder, "link").toPath()
    Files.createSymbolicLink(link, link)
    val settings = FilterSettingsFile(File(link.toFile(), "filter-config"), seal)
    assertEquals(ConfigRead(FilterConfig(), failed = true), settings.read())
    assertNull(settings.turnOn(YouTubeLevel.MODERATE, null))

    // Once the folder can be read, so can the settings: the failure was not kept.
    stored(strict)
    Files.delete(link)
    Files.createSymbolicLink(link, folder.toPath())
    assertEquals(strict, settings.read().config)
  }

  // The folder shows the file, but following it fails.
  @Test
  fun takesAFileThatItsFolderShowsForAFailedRead() {
    Files.createSymbolicLink(file.toPath(), file.toPath())

    assertTrue(FilterSettingsFile(file, seal).read().failed)
  }

  @Test
  fun startsWithoutSavingWhenTheSettingsCannotBeRead() {
    val settings = stored(strict)
    val before = file.readBytes()
    seal.broken = true

    assertEquals(AskedStart.UNSAVED, settings.askToTurnOn(youtube = null, notification = null))
    assertEquals(AskedStart.UNSAVED, settings.askToTurnOn(YouTubeLevel.STRICT, null))
    assertEquals(AskedStart.REFUSED, settings.askToTurnOn(YouTubeLevel.MODERATE, null))
    assertArrayEquals(before, file.readBytes())

    seal.broken = false
    assertEquals(AskedStart.SAVED, settings.askToTurnOn(youtube = null, notification = null))
    assertEquals(YouTubeLevel.STRICT, settings.read().config.youtube)
  }

  @Test
  fun startsWithoutSavingWhenLostSettingsCannotBeReplaced() {
    file.writeBytes(ByteArray(0))
    seal.broken = true

    assertEquals(AskedStart.UNSAVED, FilterSettingsFile(file, seal).askToTurnOn(youtube = null, notification = null))
  }

  @Test
  fun reportsAStartThatCannotBeSavedOverSettingsItKnows() {
    val settings = stored(strict.copy(enabled = false))
    settings.read()
    seal.broken = true

    assertThrows(IllegalStateException::class.java) { settings.askToTurnOn(youtube = null, notification = null) }
  }

  // Otherwise a filter turned on without its settings could never be turned off.
  @Test
  fun stopsATunnelThatRunsWithoutItsSettingsAndSavesNothing() {
    val settings = stored(strict)
    val before = file.readBytes()
    seal.broken = true
    var stops = 0

    assertTrue(settings.askToTurnOff(running = true) { stops += 1 })
    assertEquals(1, stops)
    assertFalse(settings.askToTurnOff(running = false) { stops += 1 })
    assertEquals(1, stops)
    assertArrayEquals(before, file.readBytes())

    file.writeBytes(ByteArray(0))
    assertTrue(settings.askToTurnOff(running = true) { stops += 1 })
    assertEquals(2, stops)
  }

  private val freePlace = VpnPlace(consents = { true }, activeNetwork = { null }, prepare = { true })

  private fun decide(settings: FilterSettingsFile) = RestartDecision.of(settings.read(), running = false, freePlace)

  // The stored settings still said on: the job asked for as flust is left brought the filter back.
  @Test
  fun savesAnOffItCouldNotSaveOnceTheSettingsCanBeRead() {
    val settings = stored(strict)
    seal.broken = true
    assertTrue(settings.askToTurnOff(running = true) {})
    assertEquals(RestartDecision.UNREADABLE, decide(settings))

    seal.broken = false
    assertEquals(RestartDecision.OFF, decide(settings))
    assertEquals(strict.copy(enabled = false), FilterSettingsFile(file, seal).read().config)

    assertEquals(AskedStart.SAVED, settings.askToTurnOn(youtube = null, notification = null))
    assertEquals(RestartDecision.START, decide(settings))
  }

  @Test
  fun readsAsOffWhileAnOffCannotBeSaved() {
    val settings = stored(strict)
    seal.broken = true
    settings.askToTurnOff(running = true) {}
    seal.broken = false
    seal.readOnly = true
    assertEquals(RestartDecision.OFF, decide(settings))
    assertEquals(strict, FilterSettingsFile(file, seal).read().config)

    seal.readOnly = false
    assertEquals(RestartDecision.OFF, decide(settings))
    assertFalse(FilterSettingsFile(file, seal).read().config.enabled)
  }

  @Test
  fun forgetsAnOffWhoseStopThrows() {
    val settings = stored(strict)
    seal.broken = true
    assertThrows(IllegalStateException::class.java) {
      settings.askToTurnOff(running = true) { throw IllegalStateException() }
    }
    assertFalse(settings.turnedOff)
    seal.broken = false
    assertTrue(settings.read().config.enabled)

    // The file says off, and a tunnel runs whose choice is not saved yet.
    val off = stored(strict.copy(enabled = false))
    assertThrows(IllegalStateException::class.java) {
      off.askToTurnOff(running = true) { throw IllegalStateException() }
    }
    assertFalse(off.turnedOff)
  }

  @Test
  fun reportsAStopThatFailsOverSettingsItKnows() {
    val settings = stored(strict)
    var stops = 0
    assertThrows(IllegalStateException::class.java) {
      settings.askToTurnOff(running = true) {
        stops += 1
        throw IllegalStateException()
      }
    }
    // Asked again without its settings, which stay as they were.
    assertEquals(2, stops)
    assertFalse(settings.turnedOff)
    assertTrue(settings.read().config.enabled)
    assertEquals(strict, FilterSettingsFile(file, seal).read().config)

    assertTrue(settings.askToTurnOff(running = true) { stops += 1 })
    assertEquals(3, stops)
    assertFalse(settings.read().config.enabled)
  }

  // The settings are in memory and nothing can be written any more: the person waited, confirmed, and
  // was told each time that the filter could not be turned off.
  @Test
  fun turnsOffAFilterWhoseSettingsCanBeReadButNotSaved() {
    val settings = stored(strict)
    settings.read()
    seal.readOnly = true
    assertThrows(IllegalStateException::class.java) { settings.askToTurnOff(running = false) {} }
    assertTrue(settings.read().config.enabled)

    var stops = 0
    assertTrue(settings.askToTurnOff(running = true) { stops += 1 })
    assertEquals(1, stops)
    assertEquals(RestartDecision.OFF, decide(settings))
    assertEquals(KnownSettings(enabled = false, youtubeStrict = true), settings.read().known(strict, settings.turnedOff))
    // Remembered only: another process still reads on.
    assertEquals(strict, FilterSettingsFile(file, seal).read().config)

    seal.readOnly = false
    assertEquals(RestartDecision.OFF, decide(settings))
    assertEquals(strict.copy(enabled = false), FilterSettingsFile(file, seal).read().config)
  }

  @Test
  fun remembersThatTheFilterWasTurnedOffUntilItIsOnAgain() {
    val settings = stored(strict)
    assertFalse(settings.turnedOff)
    settings.turnOffAndStop {}
    assertTrue(settings.turnedOff)
    settings.describe(words("Background service", "Running in the background"))
    assertTrue(settings.turnedOff)
    settings.turnOn(youtube = null, notification = null)
    assertFalse(settings.turnedOff)
    assertFalse(stored(FilterConfig()).also { it.describe(words("Background service", "On")) }.turnedOff)
  }

  @Test
  fun keepsNoFailedReadForTheNextRead() {
    val settings = stored(strict)
    seal.broken = true
    assertTrue(settings.read().failed)

    seal.broken = false
    assertFalse(settings.read().failed)
  }
}
