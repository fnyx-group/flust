package org.fnyxgroup.flust.reminders

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager

// Whether the discreet launcher entry of plugins/with-discreet-identity.ts is on, which
// modules/flust-privacy switches. Read each time a notification is built, so its small icon follows
// the home screen (docs/decisions/0060-discreet-mode.md).
internal object DiscreetIdentity {
  private const val ALIAS = "DiscreetIdentity"

  // The grey of muted text in the design system, #8A8994, in place of the accent.
  const val COLOR = 0xFF8A8994.toInt()

  fun on(context: Context): Boolean =
    try {
      val component = ComponentName(context.packageName, "${context.packageName}.$ALIAS")
      context.packageManager.getComponentEnabledSetting(component) ==
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED
    } catch (missing: IllegalArgumentException) {
      false
    }
}
