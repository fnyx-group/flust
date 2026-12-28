package org.fnyxgroup.flust.filter

// What flust does to bring the filter back without a tap, at boot, after an update, from a job and when
// it opens: start it only when the person left it on, no tunnel runs in this process, Android still
// holds the VPN consent and no other VPN is up.
enum class RestartDecision(val event: String) {
  START("start"),
  OFF("skipped, filter off"),
  NO_CONSENT("skipped, no consent"),
  OTHER_VPN("skipped, another VPN"),
  RUNNING("skipped, already running"),

  // Nothing says that the filter is off: the jobs stay, and the next one reads again.
  UNREADABLE("skipped, settings unreadable");

  companion object {
    // Takes Android's VPN place last, once everything else says to start.
    fun of(read: ConfigRead, running: Boolean, place: VpnPlace): RestartDecision = when {
      !read.mayBeOn -> OFF
      running -> RUNNING
      !place.consent() -> NO_CONSENT
      read.failed -> UNREADABLE
      else -> when (place.takeBack()) {
        VpnPlace.Answer.TAKEN -> START
        VpnPlace.Answer.NO_CONSENT -> NO_CONSENT
        VpnPlace.Answer.OTHER_VPN -> OTHER_VPN
      }
    }
  }
}
