package org.fnyxgroup.flust.filter

// Android gives its one VPN place to one app at a time, and forgets which at each reboot.
// VpnService.prepare() takes that place for an app whose consent still holds, and disconnects the VPN
// that has it, without a word to anyone. So nothing here calls it to read a state, and `takeBack` calls
// it only once no other VPN shows. What Android answers comes from VpnConsent, a fake in the tests.
class VpnPlace(
  private val consents: () -> Boolean,
  private val activeNetwork: () -> NetworkView?,
  private val prepare: () -> Boolean,
) {
  enum class Answer { TAKEN, NO_CONSENT, OTHER_VPN }

  // Whether the person's consent to flust's VPN holds.
  fun consent(): Boolean = consents()

  // To bring back a filter that the person left on, without a tap. The network is read just before: a
  // VPN that is connecting in that very instant has none yet, and can still lose the place. So can one
  // that leaves flust out, which flust cannot see.
  fun takeBack(): Answer = when {
    !consents() -> Answer.NO_CONSENT
    NetworkChecks.otherVpn(activeNetwork(), filterRunning = false) -> Answer.OTHER_VPN
    prepare() -> Answer.TAKEN
    else -> Answer.NO_CONSENT
  }
}
