package org.fnyxgroup.flust.filter

// Why the running tunnel gets no answer from its resolvers, for the app to show.
enum class ResolverSilence(val code: String) {
  // The phone has a network, and no resolver answers on it.
  NO_ANSWER("no-answer"),

  // The phone has no network at all.
  OFFLINE("offline"),
  ;

  companion object {
    fun of(silent: Boolean, offline: Boolean): ResolverSilence? = when {
      !silent -> null
      offline -> OFFLINE
      else -> NO_ANSWER
    }
  }
}
