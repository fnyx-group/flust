package org.fnyxgroup.flust.filter

import org.junit.Assert.assertEquals
import org.junit.Test

class VpnPlaceTest {
  private val wifi = NetworkView(vpn = false, privateDnsServer = null)
  private val otherVpn = NetworkView(vpn = true, privateDnsServer = null)
  private val ownVpn = NetworkView(vpn = true, privateDnsServer = null, own = true)

  private val on = ConfigRead(FilterConfig(enabled = true), failed = false)
  private val off = ConfigRead(FilterConfig(enabled = false), failed = false)
  private val unread = ConfigRead(FilterConfig(), failed = true)

  // Android as VpnConsent sees it. As in Vpn.java, prepare() disconnects the VPN that has the place.
  // `active` is the network of flust's own connections.
  private inner class Phone(var consent: Boolean = true, var active: NetworkView? = wifi) {
    var prepared = 0
    var prepares = true
    val place = VpnPlace(
      consents = { consent },
      activeNetwork = { active },
      prepare = {
        prepared++
        if (prepares && active == otherVpn) active = wifi
        prepares
      },
    )
  }

  private fun restart(phone: Phone, read: ConfigRead = on, running: Boolean = false) =
    RestartDecision.of(read, running, phone.place)

  @Test
  fun bringsBackAFilterLeftOnWhenThePlaceIsFree() {
    val phone = Phone()
    assertEquals(RestartDecision.START, restart(phone))
    assertEquals(1, phone.prepared)
  }

  // Each launch, each run of the periodic job and each boot disconnected it.
  @Test
  fun leavesAnotherVpnConnected() {
    val phone = Phone(active = otherVpn)
    assertEquals(RestartDecision.OTHER_VPN, restart(phone))
    assertEquals(0, phone.prepared)
    assertEquals(otherVpn, phone.active)
  }

  @Test
  fun comesBackOnceTheOtherVpnIsGone() {
    val phone = Phone(active = otherVpn)
    restart(phone)
    phone.active = wifi
    assertEquals(RestartDecision.START, restart(phone))
  }

  // Half a minute after a reboot, the network is read again: a VPN that connected meanwhile stays.
  @Test
  fun readsTheNetworkEachTime() {
    val phone = Phone()
    phone.active = otherVpn
    assertEquals(RestartDecision.OTHER_VPN, restart(phone))
    assertEquals(0, phone.prepared)
  }

  // Just after a crash, Android may still show the VPN of the process that ended.
  @Test
  fun doesNotTakeItsOwnVpnForAnotherOne() {
    assertEquals(RestartDecision.START, restart(Phone(active = ownVpn)))
  }

  @Test
  fun readsTheConsentWithoutTakingThePlace() {
    val phone = Phone(active = otherVpn)
    assertEquals(true, phone.place.consent())
    phone.consent = false
    assertEquals(false, phone.place.consent())
    assertEquals(0, phone.prepared)
  }

  @Test
  fun takesNoPlaceForAFilterThatMustNotStart() {
    val phone = Phone()
    assertEquals(RestartDecision.OFF, restart(phone, read = off))
    assertEquals(RestartDecision.RUNNING, restart(phone, running = true))
    assertEquals(RestartDecision.UNREADABLE, restart(phone, read = unread))
    phone.consent = false
    assertEquals(RestartDecision.NO_CONSENT, restart(phone))
    assertEquals(VpnPlace.Answer.NO_CONSENT, phone.place.takeBack())
    assertEquals(0, phone.prepared)
  }

  // The VPN of a work profile is among the phone's networks, but flust's connections do not take it. It
  // kept the filter off.
  @Test
  fun startsBesideTheVpnOfAnotherProfile() {
    val phone = Phone(active = wifi)
    assertEquals(RestartDecision.START, restart(phone))
    assertEquals(RestartDecision.START, restart(Phone(active = null)))
  }

  // Another app is the always-on VPN, and not connected: Android refuses.
  @Test
  fun doesNotStartWhenAndroidRefusesThePlace() {
    val phone = Phone().apply { prepares = false }
    assertEquals(RestartDecision.NO_CONSENT, restart(phone))
  }

  // A filter that ran until the phone went down waited too, and left it unfiltered for half a minute.
  @Test
  fun waitsAfterARebootOnlyWhenItHadLostThePlace() {
    assertEquals(false, StopReason.waitsAfterReboot(null))
    assertEquals(false, StopReason.waitsAfterReboot(StopReason.FAILED.code))
    assertEquals(false, StopReason.waitsAfterReboot(StopReason.BOOT_DEFERRED.code))
    assertEquals(true, StopReason.waitsAfterReboot(StopReason.REVOKED.code))
  }
}
