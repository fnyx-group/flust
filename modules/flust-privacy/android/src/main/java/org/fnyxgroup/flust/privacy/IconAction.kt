package org.fnyxgroup.flust.privacy

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.os.Build
import android.os.SystemClock
import java.util.UUID

// The one action that a long press on flust's icon offers, from Android 7.1. The launcher shows it on
// the launcher entry it is attached to, whose icon it also puts on an action dragged to the home
// screen, so it always names the entry that is on (docs/decisions/0073-urge-from-the-icon.md).
//
// flust never calls reportShortcutUsed, nor pushDynamicShortcut, which reports a use as well: the
// phone learns nothing from flust of when it is opened.
internal class IconAction(private val context: Context) {
  private val manager: ShortcutManager?
    get() = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) null else context.getSystemService(ShortcutManager::class.java)

  // The action that flust gave the phone, which gives it back with its intent to flust alone. One
  // left on the home screen counts too.
  private val given: ShortcutInfo?
    get() = manager?.run { dynamicShortcuts + pinnedShortcuts }?.firstOrNull { it.id == ID }

  fun show(label: String, entry: ComponentName) {
    manager?.dynamicShortcuts = listOf(action(label, entry))
  }

  // Android lets no app take back an action dragged to the home screen: it then opens flust.
  fun hide() {
    manager?.removeAllDynamicShortcuts()
  }

  // Moves the action to another launcher entry, which must be on already. Android would remove it
  // with the entry it is attached to. One left on the home screen alone moves too.
  fun moveTo(entry: ComponentName) {
    given?.let { replace(it, entry) }
  }

  // Notes the tap when `intent` comes from the action. Its secret serves once: Android keeps the
  // intent that started flust, and starts it again with that intent from recent apps.
  fun receive(intent: Intent?) {
    try {
      val secret = intent?.getStringExtra(SECRET) ?: return
      val action = given ?: return
      val now = SystemClock.elapsedRealtime().toDouble()
      if (!IconTap.current.arrive(secret, action.intent?.getStringExtra(SECRET), now)) return
      action.activity?.let { replace(action, it) }
    } catch (refused: RuntimeException) {
      // Another app can put anything in an intent, and the phone can refuse to answer: flust opens.
    }
  }

  private fun replace(shown: ShortcutInfo, entry: ComponentName) {
    manager?.updateShortcuts(listOf(action(shown.shortLabel ?: return, entry)))
  }

  // The intent opens flust as its icon does, through the same entry, so that recent apps show the
  // name and icon that are on. Android adds nothing to it that closes the screens already open.
  private fun action(label: CharSequence, entry: ComponentName): ShortcutInfo =
    ShortcutInfo.Builder(context, ID)
      .setActivity(entry)
      .setShortLabel(label)
      .setIcon(Icon.createWithResource(context, R.drawable.flust_breathe_icon))
      .setIntent(Intent(Intent.ACTION_MAIN).setComponent(entry).putExtra(SECRET, UUID.randomUUID().toString()))
      .build()

  private companion object {
    // Seen by the launcher, like the label.
    const val ID = "breathe"

    const val SECRET = "breathe"
  }
}
