package org.fnyxgroup.flust.privacy

// The two launcher entries of plugins/with-discreet-identity.ts, aliases of MainActivity named
// after the package. Which one is enabled is the only record of the choice: nothing is kept in the
// database, so erasing the data keeps the icon (docs/decisions/0060-discreet-mode.md).
enum class LauncherIdentity(val alias: String, val wire: String, val enabledByDefault: Boolean) {
  DEFAULT("DefaultIdentity", "default", true),
  DISCREET("DiscreetIdentity", "discreet", false),
  ;

  companion object {
    // PackageManager.COMPONENT_ENABLED_STATE_*, kept here so that this file builds without Android.
    const val STATE_DEFAULT = 0
    const val STATE_ENABLED = 1
    const val STATE_DISABLED = 2

    fun of(wire: String): LauncherIdentity? = entries.firstOrNull { it.wire == wire }

    // The entry to enable comes first and the other one after it, so that the app always has a
    // launcher entry, even when the switch stops halfway.
    fun steps(target: LauncherIdentity): List<Pair<LauncherIdentity, Boolean>> =
      listOf(target to true) + entries.filter { it != target }.map { it to false }

    fun enabled(identity: LauncherIdentity, state: Int): Boolean =
      when (state) {
        STATE_ENABLED -> true
        STATE_DISABLED -> false
        else -> identity.enabledByDefault
      }

    // Discreet only when its entry is on. Should both be on, after a switch stopped halfway, the
    // discreet one was the last asked for.
    fun current(stateOf: (LauncherIdentity) -> Int): LauncherIdentity =
      if (enabled(DISCREET, stateOf(DISCREET))) DISCREET else DEFAULT
  }
}
