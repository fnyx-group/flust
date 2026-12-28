package org.fnyxgroup.flust.filter

// Why the tunnel last stopped, for the app to show. No browsing data: one word.
enum class StopReason(val code: String) {
  STOPPED("stopped"),
  REVOKED("revoked"),
  NO_CONSENT("no-consent"),
  FAILED("failed"),
  // The compiled lists could not be read: only a new install brings them back.
  LISTS("lists"),
  // Android refused to start the service after a reboot. Not a failure: flust resumes the filter
  // when it is opened, and the always-on setting avoids it.
  BOOT_DEFERRED("boot-deferred"),
  ;

  companion object {
    // Whether the filter gives the VPNs that start with the phone some time after a reboot. Only when
    // another one had the place, or the person disconnected flust's: a filter that ran until the phone
    // went down starts at once.
    fun waitsAfterReboot(last: String?): Boolean = last == REVOKED.code
  }
}
