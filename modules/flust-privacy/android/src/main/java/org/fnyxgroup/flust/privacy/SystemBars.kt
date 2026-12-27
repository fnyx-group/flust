package org.fnyxgroup.flust.privacy

import android.app.Activity
import android.os.Build
import androidx.core.view.WindowInsetsControllerCompat

private const val LIGHT_NAVIGATION_BAR = 0xE6FFFFFF.toInt()
private const val DARK_NAVIGATION_BAR = 0x801B1B1B.toInt()

// White icons over a dark screen, black ones over a light one. Before Android 10 the navigation bar
// is not transparent: it takes the colors that React Native gives it. Before Android 8 its buttons
// are always white.
@Suppress("DEPRECATION")
internal fun applySystemBars(activity: Activity, dark: Boolean) {
  val window = activity.window
  val bars = WindowInsetsControllerCompat(window, window.decorView)
  bars.isAppearanceLightStatusBars = !dark
  val lightNavigation = !dark && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
  bars.isAppearanceLightNavigationBars = lightNavigation
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
    window.navigationBarColor = if (lightNavigation) LIGHT_NAVIGATION_BAR else DARK_NAVIGATION_BAR
  }
}
