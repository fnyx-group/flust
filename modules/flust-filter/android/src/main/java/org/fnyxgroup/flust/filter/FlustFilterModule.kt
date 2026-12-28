package org.fnyxgroup.flust.filter

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.core.content.IntentCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

// The two choices the app offers (docs/decisions/0038-content-filter.md). Adult sites, AI porn,
// strict mode and SafeSearch are always on while the filter runs: a switch for each would be a way
// to weaken the filter in a weak moment.
class FilterSettingsRecord : Record {
  // Null when the app does not know the level: the one stored stays.
  @Field val youtubeStrict: Boolean? = null
  @Field val notification: FilterNotificationRecord = FilterNotificationRecord()

  val youtube: YouTubeLevel?
    get() = youtubeStrict?.let { strict -> if (strict) YouTubeLevel.STRICT else YouTubeLevel.MODERATE }
}

// The words of the foreground service's notification, in the language chosen in the app.
class FilterNotificationRecord : Record {
  @Field val channelName: String = ""
  @Field val text: String = ""

  fun toText(): NotificationText? = NotificationText.of(channelName, text)
}

// The bridge to the filter. In the builds where the VPN service is not declared, every call
// reports the filter as unavailable and starts nothing.
class FlustFilterModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()

  private var consent: Promise? = null
  private val main = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("FlustFilter")

    OnCreate {
      appContext.reactContext?.let { if (available()) CrashRestart.install(it) }
    }

    // Called on the JavaScript thread, every two seconds while the filter screen is open: the
    // settings, the stop reason and the availability come from memory. Settings that cannot be read
    // are null, never off, unless a tunnel runs and tells them.
    Function("getStatus") {
      val store = FilterConfigStore.of(context)
      val read = store.read()
      val tunnel = FilterStatus.tunnel
      val running = tunnel != null
      val settings = read.known(tunnel, store.turnedOff)
      val networks = NetworkState.networks(context)
      mapOf(
        "available" to available(),
        "consent" to (available() && VpnConsent.holds(context)),
        "running" to running,
        "stopReason" to FilterStatus.stopReason(context),
        "enabled" to settings.enabled,
        "youtubeStrict" to settings.youtubeStrict,
        "strictPrivateDns" to NetworkChecks.strictPrivateDns(networks),
        "otherVpn" to NetworkChecks.otherVpn(NetworkState.active(context), running),
        "silence" to FilterStatus.silence()?.code,
        "alwaysOn" to FilterStatus.alwaysOn(),
        "lockdown" to FilterStatus.lockdown(),
        "pausedIfUnused" to pausedIfUnused(),
      )
    }

    // Opens Android's setting that pauses flust when it is not opened for months, which stops the
    // filter and cancels its restart jobs (docs/decisions/0049-filter-restart-after-crash.md).
    AsyncFunction("openUnusedAppSettings") {
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      try {
        val intent = IntentCompat.createManageUnusedAppRestrictionsIntent(activity, activity.packageName)
        activity.startActivityForResult(intent, UNUSED_APP_REQUEST)
        true
      } catch (unavailable: Exception) {
        false
      }
    }

    // For a tap that turns the filter on, when the consent holds: takes Android's VPN place, from
    // another VPN too. Resolves with false when Android has to ask first.
    AsyncFunction("takePlace") { available() && VpnConsent.request(context) == null }

    // For the same tap: shows Android's VPN consent dialog when it is needed. Resolves with whether
    // flust has the place.
    AsyncFunction("requestConsent") { promise: Promise ->
      if (!available()) return@AsyncFunction promise.resolve(false)
      val request = VpnConsent.request(context) ?: return@AsyncFunction promise.resolve(true)
      val activity = appContext.currentActivity ?: return@AsyncFunction promise.resolve(false)
      consent?.resolve(false)
      consent = promise
      activity.startActivityForResult(request, CONSENT_REQUEST)
    }

    // Without readable settings, only the running tunnel says that the filter is on: waits for it, and
    // resolves with whether it runs, so that the app reports one that did not start. A tap on Strict
    // YouTube comes here too: it is saved, and leaves another VPN alone.
    AsyncFunction("start") { settings: FilterSettingsRecord, promise: Promise ->
      val place = VpnConsent.place(context)
      if (!available() || !place.consent()) return@AsyncFunction promise.resolve(false)
      if (!FilterStatus.running) place.takeBack()
      val asked = FilterConfigStore.of(context).askToTurnOn(settings.youtube, settings.notification.toText())
      if (asked == AskedStart.REFUSED) return@AsyncFunction promise.resolve(false)
      val unsaved = asked == AskedStart.UNSAVED
      FilterVpnService.start(context, "app-start", unsaved)
      if (!unsaved) return@AsyncFunction promise.resolve(true)
      whenStarted(SystemClock.elapsedRealtime()) { promise.resolve(FilterStatus.running) }
    }

    // Keeps the notification's words in the language of the app, for the starts without it too.
    AsyncFunction("describe") { words: FilterNotificationRecord ->
      if (!available()) return@AsyncFunction
      val text = words.toText() ?: return@AsyncFunction
      FilterConfigStore.of(context).describe(text) ?: return@AsyncFunction
      FilterNotification.update(context, text, FilterStatus.running)
    }

    AsyncFunction("stop") {
      if (available()) {
        val off = FilterConfigStore.of(context).askToTurnOff(FilterStatus.running) { FilterVpnService.stop(context) }
        if (!off) throw UnreadableSettingsException()
      }
    }

    // Brings the tunnel back when flust opens, after Android refused to start it at boot or stopped
    // the app, unless another VPN is up. Resolves once the tunnel runs, or after a short wait, so
    // the status the app reads next is not the one from before the start. Settings that cannot be
    // read may say on: a job reads them again a few seconds later.
    AsyncFunction("resume") { promise: Promise ->
      if (!available()) return@AsyncFunction promise.resolve(false)
      val read = FilterConfigStore.of(context).read()
      val decision = RestartDecision.of(read, FilterStatus.running, VpnConsent.place(context))
      if (decision == RestartDecision.OTHER_VPN) FilterStatus.recordStop(context, StopReason.REVOKED)
      if (decision == RestartDecision.UNREADABLE) FilterRestartJob.scheduleSoon(context, "unreadable")
      if (decision != RestartDecision.START) return@AsyncFunction promise.resolve(false)
      FilterVpnService.start(context, "app-resume")
      whenRunning(SystemClock.elapsedRealtime() + RESUME_WAIT_MILLIS) { promise.resolve(true) }
    }

    // The size of the compiled lists, the time to load them, the mean time to match a name and
    // the phases of the last tunnel start in this process, shown in the development build only.
    AsyncFunction("measure") {
      val started = SystemClock.elapsedRealtimeNanos()
      val bytes = context.assets.open(FilterVpnService.LISTS_ASSET).use { it.readBytes() }
      val lists = Blocklist.read(bytes)
      val loaded = SystemClock.elapsedRealtimeNanos()
      val policy = FilterPolicy(lists, FilterConfig(enabled = true))
      val names = List(MEASURED_NAMES) { "cdn$it.static$it.example$it.com" }
      val matchStarted = SystemClock.elapsedRealtimeNanos()
      names.forEach(policy::decide)
      val matched = SystemClock.elapsedRealtimeNanos()
      mapOf(
        "entries" to lists.size,
        "bytes" to bytes.size,
        "loadMillis" to (loaded - started) / 1_000_000.0,
        "decideMicros" to (matched - matchStarted) / 1_000.0 / MEASURED_NAMES,
        "resolver" to FilterStatus.activeResolver(),
        "start" to FilterStatus.lastStart?.let { start ->
          mapOf(
            "listsMillis" to start.listsMillis,
            "listsCached" to start.listsCached,
            "trustMillis" to start.trustMillis,
            "establishMillis" to start.establishMillis,
            "totalMillis" to start.totalMillis,
          )
        },
      )
    }

    // The activity's end is often the last call before a manufacturer kills flust from recents.
    OnActivityDestroys {
      val context = appContext.reactContext ?: return@OnActivityDestroys
      if (available() && FilterConfigStore.of(context).read().mayBeOn) {
        FilterRestartJob.scheduleSoon(context, "activity-destroyed")
      }
    }

    OnActivityResult { _: Activity, payload ->
      if (payload.requestCode != CONSENT_REQUEST) return@OnActivityResult
      consent?.resolve(payload.resultCode == Activity.RESULT_OK)
      consent = null
    }
  }

  // Android 12 and later pause an app that is not opened for months, which stops it like a force
  // stop, unless the person turned it off for that app. The same switch on Android 11 only resets
  // runtime permissions, which the filter does not use. Null where Android has no such pause.
  private fun pausedIfUnused(): Boolean? =
    if (available() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      !context.packageManager.isAutoRevokeWhitelisted
    } else {
      null
    }

  private fun whenRunning(deadline: Long, done: () -> Unit) {
    if (FilterStatus.running || SystemClock.elapsedRealtime() >= deadline) return done()
    main.postDelayed({ whenRunning(deadline, done) }, RESUME_POLL_MILLIS)
  }

  private fun whenStarted(since: Long, done: () -> Unit) {
    val waited = SystemClock.elapsedRealtime() - since
    if (!RequestedStart.mayStillRun(waited, FilterStatus.running, FilterStatus.starting)) return done()
    main.postDelayed({ whenStarted(since, done) }, RESUME_POLL_MILLIS)
  }

  // The manifest does not change while the app runs.
  private var declared: Boolean? = null

  private fun available(): Boolean = declared ?: serviceDeclared().also { declared = it }

  private fun serviceDeclared(): Boolean =
    try {
      context.packageManager.getServiceInfo(ComponentName(context, FilterVpnService::class.java), 0)
      true
    } catch (missing: PackageManager.NameNotFoundException) {
      false
    }

  private companion object {
    const val CONSENT_REQUEST = 0x464c
    const val UNUSED_APP_REQUEST = 0x464d
    const val MEASURED_NAMES = 20_000
    const val RESUME_WAIT_MILLIS = 3_000L
    const val RESUME_POLL_MILLIS = 100L
  }
}

private class UnreadableSettingsException : CodedException("The filter settings cannot be read")
