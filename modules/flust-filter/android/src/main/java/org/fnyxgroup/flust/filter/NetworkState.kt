package org.fnyxgroup.flust.filter

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Process

// Reads the phone's networks for NetworkChecks. `networks` holds those of every user of the phone, a
// work profile included. `active` is the one that flust's own connections take, and a VPN of another
// profile is never that one. Needs ACCESS_NETWORK_STATE
// (docs/decisions/0041-filter-network-permissions.md); without it, or on a failure, it reports no
// network, so the app shows no bypass rather than a wrong one.
object NetworkState {
  fun networks(context: Context): List<NetworkView> =
    try {
      val connectivity = context.getSystemService(ConnectivityManager::class.java) ?: return emptyList()
      // The only synchronous way to read every network: the callbacks that replace it need a
      // registration that outlives this call.
      @Suppress("DEPRECATION")
      connectivity.allNetworks.mapNotNull { view(connectivity, it) }
    } catch (refused: SecurityException) {
      emptyList()
    }

  fun active(context: Context): NetworkView? =
    try {
      val connectivity = context.getSystemService(ConnectivityManager::class.java)
      connectivity?.activeNetwork?.let { view(connectivity, it) }
    } catch (refused: SecurityException) {
      null
    }

  private fun view(connectivity: ConnectivityManager, network: Network): NetworkView? {
    val capabilities = connectivity.getNetworkCapabilities(network) ?: return null
    val privateDns = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      connectivity.getLinkProperties(network)?.privateDnsServerName
    } else {
      null
    }
    val vpn = capabilities.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
    // Android tells the owner of a VPN to that owner alone.
    val own = vpn && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && capabilities.ownerUid == Process.myUid()
    return NetworkView(vpn, privateDns, own)
  }
}
