package org.fnyxgroup.flust.filter

// What flust needs to know about one of the phone's networks, read by NetworkState. `own`: flust's own
// VPN, which Android may still show just after the tunnel or its process ended.
data class NetworkView(val vpn: Boolean, val privateDnsServer: String?, val own: Boolean = false)

// The ways around the filter that flust can see from the networks (docs/product/content-filter.md,
// Known limits). Apart from Android, so the JVM tests cover it.
object NetworkChecks {
  // Private DNS set to a hostname sends lookups over TLS to that server, around the tunnel.
  // Automatic mode has no hostname and falls back to the tunnel's DNS.
  fun strictPrivateDns(networks: List<NetworkView>): Boolean =
    networks.any { !it.privateDnsServer.isNullOrBlank() }

  // Android runs one VPN at a time in each profile. When the network that flust's own connections take is
  // a VPN while its tunnel is down, that VPN is another app's, in this profile. `active`: that network.
  fun otherVpn(active: NetworkView?, filterRunning: Boolean): Boolean =
    !filterRunning && active != null && active.vpn && !active.own
}
