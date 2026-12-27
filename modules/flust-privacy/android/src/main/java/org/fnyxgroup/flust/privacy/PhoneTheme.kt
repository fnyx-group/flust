package org.fnyxgroup.flust.privacy

import android.app.Activity
import android.app.Application
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactApplication
import com.facebook.react.modules.appearance.AppearanceModule
import expo.modules.core.interfaces.ApplicationLifecycleListener

// The filter's service keeps the process, and JavaScript with it, after flust is swiped away. React
// Native only tells JavaScript of a change of theme from an activity that is there, so one made
// meanwhile would never reach the next screen (docs/decisions/0064-light-and-dark-themes.md).
//
// Android calls this inside Activity.onCreate, before React Native starts to draw the new screen,
// so the first one already has the right theme. onConfigurationChanged says nothing when the
// theme is the last one it sent. A first launch has no JavaScript yet, which then reads the theme.
//
// The window before the first screen is dark on every phone, and the icons of the system bars take
// the shade of the phone's theme. They are set again once the activity is created, before its first
// frame. When JavaScript is there, FlustPrivacyModule then sets its own.
class PhoneTheme :
  ApplicationLifecycleListener,
  Application.ActivityLifecycleCallbacks {
  private var created = false

  override fun onCreate(application: Application) {
    application.registerActivityLifecycleCallbacks(this)
  }

  // Another activity of the app, such as one of a library, does not follow the theme flust chose.
  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
    if (activity !is ReactActivity) return
    created = true
    val context = (activity.application as? ReactApplication)?.reactHost?.currentReactContext ?: return
    context.getNativeModule(AppearanceModule::class.java)?.onConfigurationChanged(activity)
  }

  override fun onActivityStarted(activity: Activity) {
    if (activity !is ReactActivity || !created) return
    created = false
    applySystemBars(activity, dark = true)
  }

  override fun onActivityResumed(activity: Activity) = Unit

  override fun onActivityPaused(activity: Activity) = Unit

  override fun onActivityStopped(activity: Activity) = Unit

  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

  override fun onActivityDestroyed(activity: Activity) = Unit
}
