package org.fnyxgroup.flust.filter

// What Android says of a network, as far as the filter needs it.
data class NetworkFacts(
  val internet: Boolean,
  val vpn: Boolean,
  // Whether apps may use it. Android keeps the mobile network up in the background beside a Wi-Fi, and
  // its callbacks never tell apps about it, not even when it goes.
  val foreground: Boolean,
  // Android reached the internet through it, past the sign-in page of a Wi-Fi.
  val validated: Boolean,
  // On hold, as a mobile network while the signal is gone.
  val suspended: Boolean,
) {
  val counts get() = internet && !vpn && foreground
  val works get() = validated && !suspended
}

// The phone's networks as Android reports them to the filter, apart from Android, so the JVM tests cover
// it. `changed`: a network came or went. `usable`: one that was already there works again, such as after
// the sign-in page of a Wi-Fi, or when a mobile signal is back. Android calls from its own thread, and
// repeats itself, for the strength of the signal for example.
class NetworkTracker(
  initial: Map<Long, Boolean>,
  private val changed: (Set<Long>) -> Unit,
  private val usable: () -> Unit,
) {
  // Whether each network works, or null until Android says it, right after it says that it is there.
  private val networks: MutableMap<Long, Boolean?> = initial.toMutableMap()

  val offline: Boolean
    get() = synchronized(networks) { networks.isEmpty() }

  fun available(network: Long) = report { if (network !in networks) networks[network] = null }

  fun lost(network: Long) = report { networks -= network }

  fun works(network: Long, works: Boolean) {
    val again = synchronized(networks) {
      val before = networks[network]
      if (network in networks) networks[network] = works
      works && before == false
    }
    if (again) usable()
  }

  private fun report(update: () -> Unit) = changed(
    synchronized(networks) {
      update()
      networks.keys.toSet()
    },
  )

  companion object {
    // Those of the start that the callbacks would report too, each with whether it works.
    fun initial(networks: List<Pair<Long, NetworkFacts>>): Map<Long, Boolean> =
      networks.filter { (_, facts) -> facts.counts }.associate { (network, facts) -> network to facts.works }
  }
}
