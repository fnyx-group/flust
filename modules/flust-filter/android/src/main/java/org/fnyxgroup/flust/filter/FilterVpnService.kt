package org.fnyxgroup.flust.filter

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.VpnService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

// A local VPN that carries DNS only (docs/product/content-filter.md). It reads its settings from
// FilterConfigStore and the compiled lists from the app's assets, never from the database.
class FilterVpnService : VpnService() {
  private class Tunnel(
    val descriptor: ParcelFileDescriptor,
    val engine: FilterEngine,
    val thread: Thread,
    val config: FilterConfig,
    val networks: ConnectivityManager.NetworkCallback?,
    val chain: ResolverChain,
  )

  // What a start reads off the main thread, before any tunnel exists.
  private class Prepared(val lists: Blocklist, val listsMillis: Double, val listsCached: Boolean, val trustMillis: Double)

  private var tunnel: Tunnel? = null
  private var generation = 0
  private var trigger = TRIGGER_STICKY
  private val main = Handler(Looper.getMainLooper())
  private val starts = TunnelStarts { underWay -> FilterStatus.starting = underWay }
  private val requestedStart by lazy { RequestedStart(FilterConfigStore.of(this)) }
  private val preparation: ExecutorService = Executors.newSingleThreadExecutor { task -> Thread(task, "flust-filter-start") }
  private val lists = FilterLists { Blocklist.read(assets.open(LISTS_ASSET).use { it.readBytes() }) }

  // Also installed by the module: a start by a job, at boot or by always-on runs without the app.
  override fun onCreate() {
    super.onCreate()
    CrashRestart.install(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      FilterRestartJob.cancel(this)
      starts.cancel()
      stopTunnel(StopReason.STOPPED)
      stopSelf()
      return START_NOT_STICKY
    }
    trigger = when {
      intent == null -> TRIGGER_STICKY
      intent.action == SERVICE_INTERFACE -> TRIGGER_ALWAYS_ON
      else -> intent.getStringExtra(EXTRA_TRIGGER) ?: TRIGGER_UNKNOWN
    }
    val read = FilterConfigStore.of(this).read()
    val requested = intent?.action == SERVICE_INTERFACE || intent?.getBooleanExtra(EXTRA_UNSAVED, false) == true
    // Every start but a stop may come from startForegroundService, which must be answered.
    val promoted = promote(read.config.notification)
    val decision = StartDecision.of(
      promoted,
      foregroundRequired = intent?.action == ACTION_START,
      read = read,
      requested = requested,
      running = tunnel != null,
    )
    when (decision) {
      StartDecision.START -> {
        val config = if (requested) requestedStart.start() else read.config
        if (requested) readLater()
        if (!starts.covers(config, tunnel?.config)) prepare(config)
        return START_STICKY
      }
      StartDecision.KEEP -> return START_STICKY
      else -> {
        if (decision.cancelJobs) FilterRestartJob.cancel(this)
        if (decision == StartDecision.UNREADABLE) FilterRestartJob.scheduleSoon(this, "unreadable")
        starts.cancel()
        // A filter turned off records why only when a tunnel was running; a failure always does.
        when (val reason = decision.stopReason) {
          StopReason.STOPPED, null -> {
            stopTunnel(StopReason.STOPPED)
            stopSelf()
          }
          else -> fail(reason)
        }
        return START_NOT_STICKY
      }
    }
  }

  private val readAgain: Runnable = Runnable {
    if (tunnel == null && !starts.underWay) return@Runnable
    val config = requestedStart.again()
    if (config != null && !starts.covers(config, tunnel?.config)) prepare(config)
    readLater()
  }

  private fun readLater() {
    main.removeCallbacks(readAgain)
    if (requestedStart.retries) main.postDelayed(readAgain, READ_AGAIN_MILLIS)
  }

  // Called when flust is swiped away from recents, which some manufacturers follow with a kill.
  override fun onTaskRemoved(rootIntent: Intent?) {
    if (FilterConfigStore.of(this).read().mayBeOn) FilterRestartJob.scheduleSoon(this, "task-removed")
    super.onTaskRemoved(rootIntent)
  }

  override fun onRevoke() {
    starts.cancel()
    FilterStatus.tunnelEnds.revoked(
      running = tunnel != null,
      cancelRestart = { FilterRestartJob.cancelSoon(this) },
      record = { reason -> FilterStatus.recordStop(this, reason) },
    )
    stopTunnel(StopReason.REVOKED)
    super.onRevoke()
  }

  override fun onDestroy() {
    starts.cancel()
    preparation.shutdownNow()
    if (tunnel != null) FilterLog.stopped(this, null)
    stopTunnel(null)
    lists.release()
    super.onDestroy()
  }

  // Reads the lists and the system certificates off the main thread, where they took long enough
  // on slow phones to freeze flust. A running tunnel keeps filtering with its settings meanwhile,
  // and the new one is set up only once its lists are in memory, so a tunnel is never up without
  // them. A start that a stop, a revoked consent or newer settings made stale
  // is dropped (TunnelStarts).
  private fun prepare(config: FilterConfig) {
    val ticket = starts.begin(config)
    val requested = SystemClock.elapsedRealtimeNanos()
    preparation.execute {
      val step = try {
        val listsCached = lists.cached
        val listsStarted = SystemClock.elapsedRealtimeNanos()
        val read = lists.get()
        val trustStarted = SystemClock.elapsedRealtimeNanos()
        val failure: Throwable? = try {
          SystemTrust.context()
          null
        } catch (untrusted: Exception) {
          untrusted
        }
        val trusted = SystemClock.elapsedRealtimeNanos()
        val prepared = Prepared(read, millis(listsStarted, trustStarted), listsCached, millis(trustStarted, trusted))
        Runnable {
          if (!starts.finish(ticket)) return@Runnable
          if (failure != null) fail(StopReason.FAILED, failure) else startTunnel(config, prepared, requested)
          starts.done()
        }
      } catch (unreadable: Exception) {
        Runnable {
          if (!starts.finish(ticket)) return@Runnable
          fail(StopReason.LISTS, unreadable)
          starts.done()
        }
      }
      main.post(step)
    }
  }

  // Sets up a new tunnel, then closes the one it replaces, so lookups never leave the filter in
  // between. Android's resolver keeps the answers it cached before (TunnelRoutes.DNS), so SafeSearch
  // answers last a minute at most (Dns.rewritten).
  private fun startTunnel(config: FilterConfig, prepared: Prepared, requested: Long): Boolean {
    val establishing = SystemClock.elapsedRealtimeNanos()
    var descriptor: ParcelFileDescriptor? = null
    var started: FilterEngine? = null
    var networks: ConnectivityManager.NetworkCallback? = null
    try {
      generation = (generation + 1) % TunnelRoutes.DNS.size
      val session = (config.notification ?: NotificationText.DEFAULT).channelName
      val established = builder(TunnelRoutes.DNS[generation], session).establish() ?: return fail(StopReason.NO_CONSENT)
      descriptor = established
      val trust = SystemTrust.context()
      val client = { endpoint: ResolverEndpoint ->
        val transport = ResolverTransport(endpoint, { socket -> protect(socket) }, trust)
        ResolverClient(transport::connect, SystemClock::elapsedRealtime, transport::close)
      }
      // The resolvers speak HTTP/2 only to a client that asks for it in the TLS handshake, which Android
      // lets an app do from version 10.
      val https = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Resolvers.HTTPS_CHAIN else emptyList()
      // A probe can wait up to 22 seconds on a network that says nothing, over DNS over TLS then over
      // HTTPS: those of the next network need threads of their own meanwhile.
      val threads = BackgroundThreads(Resolvers.CHAIN.size * NETWORKS_AT_ONCE)
      val chain = ResolverChain(
        Resolvers.CHAIN.map(client),
        threads,
        SystemClock::elapsedRealtime,
        silent = tunnel?.chain?.silent == true,
        https = https.map(client),
      )
      val engine = FilterEngine(prepared.lists, config, chain, chain::stop, SystemClock::elapsedRealtime)
      started = engine
      val reader = Thread({
        engine.run(FileInputStream(established.fileDescriptor), FileOutputStream(established.fileDescriptor))
        // The loop ends by itself when the tunnel fails, or when a newer tunnel replaced it. Only
        // the first stops the service, so the app shows the filter as inactive.
        main.post {
          if (tunnel?.engine === engine) {
            stopTunnel(StopReason.FAILED)
            FilterStatus.tunnelEnds.failed(SystemClock.elapsedRealtime()) { delay ->
              FilterRestartJob.scheduleSoon(this, "tunnel-failed", delay)
            }
            stopSelf()
          }
        }
      }, "flust-filter")
      val previous = tunnel
      val tracker = trackNetworks(chain)
      networks = tracker?.let(::watchNetworks)
      val watched = tracker.takeIf { networks != null }
      tunnel = Tunnel(established, engine, reader, config, networks, chain)
      FilterStatus.activeResolver = { chain.active()?.let(Resolvers.NAMES::get) }
      FilterStatus.silence = {
        chain.recheck()
        ResolverSilence.of(chain.silent, offline = watched?.offline == true)
      }
      FilterStatus.alwaysOn = { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) isAlwaysOn else null }
      FilterStatus.lockdown = { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) isLockdownEnabled else null }
      reader.start()
      previous?.let(::close)
    } catch (error: Exception) {
      // An established tunnel that no thread reads would swallow every lookup.
      started?.stop()
      networks?.let(::unwatch)
      try {
        descriptor?.close()
      } catch (ignored: Exception) {
      }
      return fail(StopReason.FAILED, error)
    }
    FilterStatus.tunnel = config
    FilterStatus.recordStop(this, null)
    FilterLog.restart(this, "tunnel running after $trigger")
    FilterRestartJob.schedulePeriodic(this)
    val running = SystemClock.elapsedRealtimeNanos()
    FilterStatus.lastStart = TunnelStartTiming(
      listsMillis = prepared.listsMillis,
      listsCached = prepared.listsCached,
      trustMillis = prepared.trustMillis,
      establishMillis = millis(establishing, running),
      totalMillis = millis(requested, running),
    )
    return true
  }

  private fun promote(text: NotificationText?): Boolean =
    try {
      ServiceCompat.startForeground(this, FilterNotification.ID, FilterNotification.build(this, text), foregroundType())
      true
    } catch (refused: Exception) {
      FilterLog.restart(this, "foreground refused after $trigger", refused)
      false
    }

  // A VPN app with the user's consent may use the system-exempted type from Android 14.
  private fun foregroundType(): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED else 0

  private fun millis(from: Long, to: Long): Double = (to - from) / 1_000_000.0

  private fun fail(reason: StopReason, error: Throwable? = null): Boolean {
    FilterLog.stopped(this, reason, error)
    stopTunnel(null)
    FilterStatus.recordStop(this, reason)
    stopSelf()
    return false
  }

  // The session is named like the notification's channel, neutral words that the system shows
  // in its VPN screens, never the app's name (docs/decisions/0060-discreet-mode.md).
  private fun builder(dns: DnsAddresses, session: String): Builder = Builder().apply {
    setSession(session)
    setMtu(TunnelRoutes.MTU)
    setBlocking(true)
    addAddress(TunnelRoutes.INTERFACE_V4, 32)
    addAddress(TunnelRoutes.INTERFACE_V6, 128)
    addDnsServer(dns.v4)
    addDnsServer(dns.v6)
    addRoute(dns.v4, 32)
    addRoute(dns.v6, 128)
    TunnelRoutes.RESOLVERS.forEach { addRoute(it, TunnelRoutes.prefixLength(it)) }
    // A VPN is metered by default from Android 10, which would make apps hold back on Wi-Fi.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) setMetered(false)
    packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
      setConfigureIntent(
        PendingIntent.getActivity(this@FilterVpnService, 0, launch, PendingIntent.FLAG_IMMUTABLE),
      )
    }
  }

  private fun stopTunnel(reason: StopReason?) {
    val running = tunnel ?: return
    tunnel = null
    FilterStatus.activeResolver = { null }
    FilterStatus.silence = { null }
    FilterStatus.alwaysOn = { null }
    FilterStatus.lockdown = { null }
    close(running)
    FilterStatus.tunnel = null
    if (reason != null) {
      FilterLog.stopped(this, reason)
      FilterStatus.recordStop(this, reason)
    }
  }

  // A resolver that fails on one network may answer on the next, and the other way round, and none
  // answers on a Wi-Fi that waits for a sign-in. The chain is probed once at the start: the callback
  // first reports the networks already there. Null when Android does not tell the networks: the chain
  // is then probed at the start and after failures only.
  private fun trackNetworks(chain: ResolverChain): NetworkTracker? {
    val initial = currentNetworks()
    chain.start(initial?.keys)
    return initial?.let { NetworkTracker(it, chain::networksChanged, chain::networkWorks) }
  }

  private fun watchNetworks(tracker: NetworkTracker): ConnectivityManager.NetworkCallback? {
    val connectivity = getSystemService(ConnectivityManager::class.java) ?: return null
    val request = NetworkRequest.Builder()
      .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
      .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
      .build()
    val callback = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) = tracker.available(network.networkHandle)

      override fun onLost(network: Network) = tracker.lost(network.networkHandle)

      override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) =
        tracker.works(network.networkHandle, facts(capabilities).works)
    }
    return try {
      connectivity.registerNetworkCallback(request, callback)
      callback
    } catch (refused: SecurityException) {
      null
    }
  }

  // Android 8 and earlier say neither whether a network is on hold nor whether apps may use it.
  private fun facts(capabilities: NetworkCapabilities): NetworkFacts {
    val recent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
    return NetworkFacts(
      internet = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET),
      vpn = !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN),
      foreground = !recent || capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_FOREGROUND),
      validated = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED),
      suspended = recent && !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_SUSPENDED),
    )
  }

  // The networks that the callback above reports, read synchronously as in NetworkState.
  private fun currentNetworks(): Map<Long, Boolean>? =
    try {
      val connectivity = getSystemService(ConnectivityManager::class.java)
      @Suppress("DEPRECATION")
      connectivity?.allNetworks?.mapNotNull { network ->
        connectivity.getNetworkCapabilities(network)?.let { network.networkHandle to facts(it) }
      }?.let(NetworkTracker::initial)
    } catch (refused: SecurityException) {
      null
    }

  // A callback already unregistered, by the tunnel's own close, throws.
  private fun unwatch(callback: ConnectivityManager.NetworkCallback) {
    try {
      getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(callback)
    } catch (unregistered: IllegalArgumentException) {
    }
  }

  private fun close(old: Tunnel) {
    old.networks?.let(::unwatch)
    old.engine.stop()
    try {
      old.descriptor.close()
    } catch (ignored: Exception) {
    }
    old.thread.interrupt()
  }

  companion object {
    const val ACTION_START = "org.fnyxgroup.flust.filter.START"
    const val ACTION_STOP = "org.fnyxgroup.flust.filter.STOP"
    const val LISTS_ASSET = "filter-lists.bin"
    private const val EXTRA_TRIGGER = "org.fnyxgroup.flust.filter.TRIGGER"
    private const val EXTRA_UNSAVED = "org.fnyxgroup.flust.filter.UNSAVED"
    private const val TRIGGER_STICKY = "sticky-restart"
    private const val TRIGGER_ALWAYS_ON = "always-on"
    private const val TRIGGER_UNKNOWN = "unknown"
    private const val READ_AGAIN_MILLIS = 60_000L
    private const val NETWORKS_AT_ONCE = 3

    // A foreground start, so that Android 8 and later accept it from the background: the
    // consent to the VPN exempts it from the background start limits of Android 12 and later.
    // `unsaved`: the person asked for the filter and its settings cannot be read (AskedStart).
    fun start(context: Context, trigger: String, unsaved: Boolean = false) {
      val intent = Intent(context, FilterVpnService::class.java)
        .setAction(ACTION_START)
        .putExtra(EXTRA_TRIGGER, trigger)
        .putExtra(EXTRA_UNSAVED, unsaved)
      ContextCompat.startForegroundService(context, intent)
    }

    fun stop(context: Context) {
      context.startService(Intent(context, FilterVpnService::class.java).setAction(ACTION_STOP))
    }
  }
}
