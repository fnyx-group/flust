package org.fnyxgroup.flust.filter

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

// Restarts the filter after a reboot or an update, when it was on, the VPN consent still holds and no
// other VPN is up (RestartDecision). After a reboot it first waits when another VPN had the place, so
// that one that starts with the phone gets it back. Android may refuse to start a service from the
// background: the filter then starts again when flust is opened, and the always-on VPN setting starts
// it at boot without flust.
class FilterBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED -> when {
        !FilterConfigStore.of(context).read().mayBeOn -> return
        StopReason.waitsAfterReboot(FilterStatus.stopReason(context)) -> FilterRestartJob.scheduleAfterBoot(context)
        else -> FilterRestartJob.restartAtStartup(context, "boot")
      }

      Intent.ACTION_MY_PACKAGE_REPLACED -> FilterRestartJob.restartAtStartup(context, "update")
    }
  }
}
