package org.fnyxgroup.flust.filter

// A filter that must run whatever its settings say: always-on started it, or the person turned it on
// while they could not be read. It runs with the strongest settings while nothing tells which level
// was chosen. Until what runs is what is stored, `retries` asks the service to call `again` later, so
// that flust does not go on saying something else than what the tunnel does.
class RequestedStart(private val store: FilterSettingsFile) {
  var retries = false
    private set

  // An earlier turning off no longer counts.
  fun start(): FilterConfig {
    store.forgetOff()
    return turnOn(store.read()) { it.copy(enabled = true) }
  }

  // What to run from now on, or null to leave the tunnel as it is. Lost settings can never be read:
  // the tunnel stays with the strongest ones until the person changes them. A filter turned off
  // since is not turned on again: its stop is on its way.
  fun again(): FilterConfig? {
    val read = store.read()
    retries = read.failed && !read.lost
    if (read.failed || store.turnedOff) return null
    return turnOn(read) { if (store.turnedOff) it else it.copy(enabled = true) }.takeIf { it.enabled }
  }

  private fun turnOn(read: ConfigRead, change: (FilterConfig) -> FilterConfig): FilterConfig {
    val saved = try {
      store.update(change = change)
    } catch (unsaved: Exception) {
      null
    }
    val config = saved ?: if (read.failed) FilterConfig.STRONGEST else read.config.copy(enabled = true)
    val stored = store.read()
    retries = !stored.lost && stored.config != config
    return config
  }

  companion object {
    // For the service to receive the start.
    const val RECEIVED_MILLIS = 3_000L

    // For a start under way, which reads the lists and sets up the tunnel, on a phone that is slow or
    // busy.
    const val LONGEST_MILLIS = 15_000L

    // Whether the app waits longer before it says that a start asked for failed.
    fun mayStillRun(waitedMillis: Long, running: Boolean, starting: Boolean): Boolean =
      !running && waitedMillis < if (starting) LONGEST_MILLIS else RECEIVED_MILLIS
  }
}
