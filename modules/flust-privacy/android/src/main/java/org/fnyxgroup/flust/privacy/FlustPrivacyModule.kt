package org.fnyxgroup.flust.privacy

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.SystemClock
import android.provider.Settings
import android.view.WindowManager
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

  // The same for the system bars, whose icons take the theme of flust and not the phone's.
  private var darkSystemBars: Boolean? = null

  override fun definition() = ModuleDefinition {
    Name("FlustPrivacy")

    Events(ICON_TAP_EVENT)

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

    // PhoneTheme makes the bars dark as the activity is created. React Native never sets the
    // navigation bar after that, and drops a change of the status bar while there is no current
    // activity (docs/decisions/0064-light-and-dark-themes.md).
    AsyncFunction("setDarkSystemBars") { dark: Boolean ->
      darkSystemBars = dark
      appContext.currentActivity?.let { applySystemBars(it, dark) }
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
        // Between the two: the new entry is on, and the action has not gone with the old one yet.
        if (on) moveIconAction(context, identity)
      }
    }

    // The action of a long press on the icon, whose label is in the language of flust
    // (docs/decisions/0073-urge-from-the-icon.md).
    AsyncFunction("setIconAction") { label: String ->
      val context = appContext.reactContext ?: throw NoContextException()
      val shown = LauncherIdentity.current { state(context, it) }
      IconAction(context).show(label, component(context, shown))
    }

    AsyncFunction("clearIconAction") {
      val context = appContext.reactContext ?: throw NoContextException()
      IconAction(context).hide()
    }

    // When that action was tapped, on the clock of elapsedMs, once. Null when it was not.
    AsyncFunction("takeIconTap") { IconTap.current.take() }

    // ActivityPrivacy has read the intent. Without what was tapped: JavaScript takes it, whether it
    // hears this or only starts later.
    OnNewIntent {
      if (IconTap.current.waiting) sendEvent(ICON_TAP_EVENT, emptyMap<String, Any>())
    }

    // OnActivityEntersForeground can fire on the JS thread, and only the UI thread may touch the
    // window.
    OnActivityEntersForeground {
      val activity = appContext.currentActivity ?: return@OnActivityEntersForeground
      activity.runOnUiThread {
        secure?.let { apply(activity, it) }
        darkSystemBars?.let { applySystemBars(activity, it) }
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

  // The icon changes even when the phone refuses the action.
  private fun moveIconAction(context: Context, identity: LauncherIdentity) {
    try {
      IconAction(context).moveTo(component(context, identity))
    } catch (refused: RuntimeException) {
      // Whatever the reason, the old entry must still be turned off. The next launch sets the action
      // again.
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

  private class NoContextException :
    CodedException("No context to change the launcher entry")

  private class UnknownIdentityException(wire: String) :
    CodedException("Unknown identity: $wire")

  private class NoActivityException :
    CodedException("No activity to protect from screenshots")

  private companion object {
    const val ICON_TAP_EVENT = "onIconTap"
  }
}
