package org.fnyxgroup.flust.filter

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.Process

// The only file that calls VpnService.prepare(), which can disconnect another VPN (VpnPlace).
object VpnConsent {
  // AppOpsManager.OPSTR_ACTIVATE_VPN, which the SDK leaves out. Android keeps the consent there, and
  // reads it there itself in prepare() and establish(), from Android 7 to 17.
  private const val ACTIVATE_VPN = "android:activate_vpn"

  // Reads the consent and changes nothing.
  fun holds(context: Context): Boolean {
    val operations = context.getSystemService(AppOpsManager::class.java) ?: return false
    val mode = try {
      operations.checkOpNoThrow(ACTIVATE_VPN, Process.myUid(), context.packageName)
    } catch (unknown: IllegalArgumentException) {
      return false
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  fun place(context: Context) = VpnPlace(
    consents = { holds(context) },
    activeNetwork = { NetworkState.active(context) },
    prepare = { VpnService.prepare(context) == null },
  )

  // Only for a tap that turns the filter on: takes the place, from another VPN too. Null once flust has
  // it, or Android's dialog to show first.
  fun request(context: Context): Intent? = VpnService.prepare(context)
}
