package org.fnyxgroup.flust.privacy

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.view.WindowManager
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// FLAG_SECURE without expo-screen-capture, which registers a screenshot observer as it loads and
// crashes without DETECT_SCREEN_CAPTURE, a permission flust blocks since it detects nothing.
// ActivityPrivacy sets it as the activity is created; setSecure confirms it from JavaScript and
// reports a failure there.
class FlustPrivacyModule : Module() {
  // Applied again to each activity that comes to the foreground, so a recreated one is covered.
  // Null until setSecure is called, so a build that never calls it, such as the development
  // build, never touches the window from here.
  private var secure: Boolean? = null

  // The same for the navigation bar, whose buttons take the theme of flust and not the phone's.
  private var darkNavigationBar: Boolean? = null

  override fun definition() = ModuleDefinition {
    Name("FlustPrivacy")

    // elapsedRealtime keeps counting while the phone sleeps, unlike the clock behind
    // performance.now(), and changing the date and time does not move it.
    Function("elapsedMs") { SystemClock.elapsedRealtime().toDouble() }

    // elapsedRealtime starts again from zero at each boot. The boot count tells a wait saved with
    // it whether the phone restarted since. -1 when Android does not say.
    Function("bootCount") {
      val resolver = appContext.reactContext?.contentResolver ?: return@Function -1
      Settings.Global.getInt(resolver, Settings.Global.BOOT_COUNT, -1)
    }

    AsyncFunction("setSecure") { on: Boolean ->
      secure = on
      val activity = appContext.currentActivity ?: throw NoActivityException()
      apply(activity, on)
    }.runOnQueue(Queues.MAIN)

    // React Native sets the buttons of the navigation bar once, as the activity is created, so
    // they would keep the shade of the theme before (docs/decisions/0064-light-and-dark-themes.md).
    AsyncFunction("setDarkNavigationBar") { dark: Boolean ->
      darkNavigationBar = dark
      appContext.currentActivity?.let { applyNavigationBar(it, dark) }
    }.runOnQueue(Queues.MAIN)

    // The identity the launcher shows, "default" or "discreet" (docs/decisions/0060-discreet-mode.md).
    AsyncFunction("identity") {
      val context = appContext.reactContext ?: return@AsyncFunction LauncherIdentity.DEFAULT.wire
      LauncherIdentity.current { state(context, it) }.wire
    }

    // DONT_KILL_APP keeps the app running. The launcher can take a few seconds to show the change.
    AsyncFunction("setIdentity") { wire: String ->
      val context = appContext.reactContext ?: throw NoContextException()
      val target = LauncherIdentity.of(wire) ?: throw UnknownIdentityException(wire)
      for ((identity, on) in LauncherIdentity.steps(target)) {
        context.packageManager.setComponentEnabledSetting(
          component(context, identity),
          if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP,
        )
      }
    }

    // OnActivityEntersForeground can fire on the JS thread, and only the UI thread may touch the
    // window.
    OnActivityEntersForeground {
      val activity = appContext.currentActivity ?: return@OnActivityEntersForeground
      activity.runOnUiThread {
        secure?.let { apply(activity, it) }
        darkNavigationBar?.let { applyNavigationBar(activity, it) }
      }
    }
  }

  private fun apply(activity: Activity, on: Boolean) {
    if (on) {
      activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    } else {
      activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
  }

  // Before Android 10 the bar is not transparent: it takes the colors that React Native gives it.
  // Before Android 8 its buttons are always white.
  @Suppress("DEPRECATION")
  private fun applyNavigationBar(activity: Activity, dark: Boolean) {
    val light = !dark && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
    val window = activity.window
    WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars = light
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      window.navigationBarColor = if (light) LIGHT_NAVIGATION_BAR else DARK_NAVIGATION_BAR
    }
  }

  private fun component(context: Context, identity: LauncherIdentity) =
    ComponentName(context.packageName, "${context.packageName}.${identity.alias}")

  // A build without the aliases, which the config plugin always adds, reads as the default.
  private fun state(context: Context, identity: LauncherIdentity): Int =
    try {
      context.packageManager.getComponentEnabledSetting(component(context, identity))
    } catch (missing: IllegalArgumentException) {
      LauncherIdentity.STATE_DEFAULT
    }

  private companion object {
    const val LIGHT_NAVIGATION_BAR = 0xE6FFFFFF.toInt()
    const val DARK_NAVIGATION_BAR = 0x801B1B1B.toInt()
  }

  private class NoContextException :
    CodedException("No context to change the launcher entry")

  private class UnknownIdentityException(wire: String) :
    CodedException("Unknown identity: $wire")

  private class NoActivityException :
    CodedException("No activity to protect from screenshots")
}
