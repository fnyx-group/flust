package org.fnyxgroup.flust.privacy

// A tap on the action of flust's icon, from the intent that brings it until JavaScript takes it, once
// (docs/decisions/0073-urge-from-the-icon.md). It holds the time of the tap, in milliseconds since the
// phone started, so that JavaScript drops one that has waited too long.
class IconTap {
  private var tappedAt: Double? = null

  val waiting: Boolean
    @Synchronized get() = tappedAt != null

  // `given` is the secret that the intent carries, and `kept` the one that flust gave the phone with
  // the action. Any app can start flust, but none knows it.
  @Synchronized
  fun arrive(given: String?, kept: String?, now: Double): Boolean {
    if (given == null || given != kept) return false
    tappedAt = now
    return true
  }

  // A new activity. The process can outlive the one before, with the filter on: a tap that waited
  // there behind the lock is not for a later launch from the icon.
  @Synchronized
  fun forget() {
    tappedAt = null
  }

  @Synchronized
  fun take(): Double? = tappedAt.also { tappedAt = null }

  companion object {
    val current = IconTap()
  }
}
