package org.fnyxgroup.flust.filter

// What follows a tunnel that ends without the person asking, apart from Android, so the JVM tests cover
// it. Kept for the life of the process, which a stopped service does not end.
class TunnelEnds {
  private var lastFailure: Long? = null

  // By itself, while flust lives on: the restart job comes in seconds, or in a minute when that just
  // happened. The periodic one would only come up to 15 minutes later. `now`: the clock since boot.
  fun failed(now: Long, schedule: (Long) -> Unit) {
    val delay = CrashRestartDecision.afterTunnelFailure(lastFailure, now)
    lastFailure = now
    schedule(delay)
  }

  // By Android, for another VPN or from its settings. The tunnel may have ended just before Android says
  // why: it did not fail, and must not come back over the VPN that is taking its place.
  fun revoked(running: Boolean, cancelRestart: () -> Unit, record: (StopReason) -> Unit) {
    cancelRestart()
    if (!running) record(StopReason.REVOKED)
  }
}
