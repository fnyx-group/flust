package org.fnyxgroup.flust.filter

import java.io.Closeable
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.InterruptedIOException
import java.io.OutputStream
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import kotlin.random.Random

// One TLS connection to a resolver, over DNS over TLS or DNS over HTTPS. It carries one query at a
// time. A kept connection serves probes and queries, which wait `readMillis` for their answer at most.
interface ResolverConnection : Closeable {
  var lastUsed: Long

  // False once the resolver said that it takes no other query on this connection.
  val reusable: Boolean

  fun exchange(query: ByteArray, readMillis: Int = Timeouts.PROBE.readMillis): ByteArray
}

// DNS over TLS frames each message with its length (RFC 7858).
class DotConnection(
  input: InputStream,
  output: OutputStream,
  private val closeable: Closeable,
  private val readTimeout: (Int) -> Unit = {},
) : ResolverConnection {
  private val input = DataInputStream(input)
  private val output = DataOutputStream(output)
  override var lastUsed = 0L
  override val reusable = true

  override fun exchange(query: ByteArray, readMillis: Int): ByteArray {
    if (query.size > 0xffff) throw IOException("The query is too long")
    readTimeout(readMillis)
    output.writeShort(query.size)
    output.write(query)
    output.flush()
    val answer = ByteArray(input.readUnsignedShort())
    input.readFully(answer)
    return answer
  }

  override fun close() {
    try {
      closeable.close()
    } catch (ignored: IOException) {
    }
  }
}

// Queries one resolver over a few kept-alive connections. A connection the resolver closed while
// idle fails on its next query, which then goes once more over a new connection. A timeout
// (InterruptedIOException, which SocketTimeoutException extends) does not: the resolver is too
// slow, and the chain moves on. `closeTransport` ends the sockets still
// connecting when the client closes. `now` is a clock that the date settings do not move, and that
// runs while the phone sleeps.
class ResolverClient(
  private val connect: (Timeouts) -> ResolverConnection,
  private val now: () -> Long,
  private val closeTransport: () -> Unit = {},
  private val maxIdle: Int = 4,
  private val idleMillis: Long = 20_000,
) {
  private val idle = ArrayDeque<ResolverConnection>()
  private val busy = mutableSetOf<ResolverConnection>()
  private var closed = false

  fun exchange(query: ByteArray, timeouts: Timeouts): ByteArray {
    take()?.let { reused ->
      try {
        return reused.exchange(query, timeouts.readMillis).also { release(reused) }
      } catch (error: Exception) {
        discard(reused)
        if (error !is IOException || error is InterruptedIOException) throw error
      }
    }
    if (isClosed()) throw IOException("The filter has stopped")
    val fresh = connect(timeouts)
    if (!adopt(fresh)) {
      fresh.close()
      throw IOException("The filter has stopped")
    }
    try {
      return fresh.exchange(query, timeouts.readMillis).also { release(fresh) }
    } catch (error: Exception) {
      discard(fresh)
      throw error
    }
  }

  // Closes the kept connections, those in use and those being opened.
  fun close() {
    val connections = synchronized(this) {
      closed = true
      (idle + busy).also {
        idle.clear()
        busy.clear()
      }
    }
    connections.forEach(ResolverConnection::close)
    closeTransport()
  }

  // After a change of network the kept connections run over the old one.
  fun closeIdle() {
    val connections = synchronized(this) { idle.toList().also { idle.clear() } }
    connections.forEach(ResolverConnection::close)
  }

  private fun isClosed() = synchronized(this) { closed }

  private fun take(): ResolverConnection? {
    val stale = mutableListOf<ResolverConnection>()
    val connection = synchronized(this) {
      var found: ResolverConnection? = null
      while (found == null && idle.isNotEmpty()) {
        val candidate = idle.removeLast()
        if (now() - candidate.lastUsed > idleMillis) stale += candidate else found = candidate
      }
      found?.also { busy += it }
    }
    stale.forEach(ResolverConnection::close)
    return connection
  }

  private fun adopt(connection: ResolverConnection): Boolean = synchronized(this) { !closed && busy.add(connection) }

  private fun release(connection: ResolverConnection) {
    connection.lastUsed = now()
    val kept = synchronized(this) {
      busy -= connection
      !closed && connection.reusable && idle.size < maxIdle && idle.add(connection)
    }
    if (!kept) connection.close()
  }

  private fun discard(connection: ResolverConnection) {
    synchronized(this) { busy -= connection }
    connection.close()
  }
}

// Where the chain runs its probes, away from the queries. Production runs them on a few threads
// of their own; the tests run them by hand.
interface Background {
  fun run(task: () -> Unit)

  fun schedule(delayMillis: Long, task: () -> Unit)

  fun stop()
}

// A task handed in after stop() is dropped: the network callback or a query may still reach the
// chain while the tunnel closes, and an exception there would end the process.
class BackgroundThreads(threads: Int) : Background {
  private val executor: ScheduledExecutorService = ScheduledThreadPoolExecutor(threads) { task ->
    Thread(task, "flust-filter-probe").apply { isDaemon = true }
  }.apply {
    setKeepAliveTime(IDLE_SECONDS, TimeUnit.SECONDS)
    allowCoreThreadTimeOut(true)
  }

  override fun run(task: () -> Unit) {
    try {
      executor.execute(task)
    } catch (stopped: RejectedExecutionException) {
    }
  }

  override fun schedule(delayMillis: Long, task: () -> Unit) {
    try {
      executor.schedule(task, delayMillis, TimeUnit.MILLISECONDS)
    } catch (stopped: RejectedExecutionException) {
    }
  }

  override fun stop() {
    executor.shutdownNow()
  }

  private companion object {
    const val IDLE_SECONDS = 30L
  }
}

// The resolvers in the order flust prefers them (Resolvers.CHAIN, docs/decisions/0051-resolver-chain-dns-sb.md).
// Probes in the background tell which ones answer, and a query goes to the first that passed, so
// it never waits on one known to fail. A resolver fails a query on any error, a timeout of the
// short query budgets included, or on REFUSED: it will not answer this phone. SERVFAIL, NXDOMAIN
// and every other answer are the answer, but a SERVFAIL also probes the resolver, so that one
// that answers everything with errors is found out. When every resolver failed, the query fails
// and gets SERVFAIL: there is no other way out, plain DNS included. It then has the resolvers tried
// again, so that DNS comes back soon after the signal, at no cost while no app asks for anything.
//
// `https` has the same resolvers over DNS over HTTPS, for a network that blocks DNS over TLS
// (docs/decisions/0069-filter-through-https.md). They get a query or a probe only while every resolver
// has failed over DNS over TLS on this network, and are forgotten as soon as one passes a probe there:
// the planned probes of DNS over TLS go on meanwhile. Empty where Android cannot do it.
//
// `now` is a clock that the date settings do not move, and that runs while the phone sleeps.
// `silent`: what the chain that this one replaces last found.
class ResolverChain(
  tls: List<ResolverClient>,
  private val background: Background,
  private val now: () -> Long,
  silent: Boolean = false,
  https: List<ResolverClient> = emptyList(),
) : Upstream {
  private enum class State { UNKNOWN, PASSED, FAILED }

  private class Resolver {
    var state = State.UNKNOWN
    // Bumped when what was found no longer counts, a probe that still runs included.
    var round = 0
    // The round a probe is running for, so that a second one does not start beside it.
    var probing: Int? = null
    // Probes failed in a row, which set the wait before the next one.
    var failures = 0
    // Bumped by every newer plan, so that an older scheduled probe does nothing.
    var plan = 0

    fun forget() {
      state = State.UNKNOWN
      again()
    }

    // A new probe can start beside one that still runs, and the waits start over.
    fun again() {
      round++
      plan++
      failures = 0
    }
  }

  private val resolvers = tls + https
  private val overTls = tls.indices
  private val overHttps = tls.size until resolvers.size
  private val states = List(resolvers.size) { Resolver() }
  private var networks: Set<Long>? = null
  private var lastRetry: Long? = null
  private var downSince: Long? = null

  // Whether no resolver answers, either way: every one failed its last probe, and none passed one since.
  // A query that failed on all of them is not enough, since the probes that follow at once may well pass.
  @Volatile
  var silent = silent
    private set

  // Probes every resolver over DNS over TLS. `networks` are the phone's networks as the tunnel starts,
  // so that the network callback reporting them again does not count as a change.
  fun start(networks: Set<Long>? = null) {
    synchronized(this) { this.networks = networks }
    overTls.forEach(::probeNow)
  }

  // What passed or failed on the previous network says nothing of this one: every resolver is
  // unknown again until its probe ends, a probe that started before no longer counts, and the
  // waits start over.
  fun networksChanged(networks: Set<Long>) {
    synchronized(this) {
      if (networks == this.networks) return
      this.networks = networks
      forget()
    }
    background.run { resolvers.forEach(ResolverClient::closeIdle) }
    overTls.forEach(::probeNow)
  }

  // A network that was there works again. Nothing to do when a resolver answers over DNS over TLS.
  // Otherwise the probes that wait on the silence of before no longer count, and new ones start beside
  // them. A resolver that answers over HTTPS keeps the queries until one of these passes.
  fun networkWorks() {
    synchronized(this) {
      if (overTls.any { states[it].state == State.PASSED }) return
      if (overHttps.any { states[it].state == State.PASSED }) overTls.forEach { states[it].again() } else forget()
    }
    overTls.forEach(::probeNow)
  }

  // For the screens, which read the state of the filter: no app may be asking for a name meanwhile.
  fun recheck() {
    if (synchronized(this) { states.all { it.state == State.FAILED } }) retryAll()
  }

  private fun forget() {
    lastRetry = null
    downSince = null
    states.forEach(Resolver::forget)
  }

  fun stop() {
    background.stop()
    resolvers.forEach(ResolverClient::close)
  }

  // The index of the resolver queries go to first, those over HTTPS after the others, or null when
  // none passed a probe.
  fun active(): Int? = synchronized(this) { states.indexOfFirst { it.state == State.PASSED }.takeIf { it >= 0 } }

  // The resolvers that passed, in order, then the ones not probed yet, in order, all with the
  // short query budgets. Never one that failed. Then the same over HTTPS, when each has failed.
  override fun exchange(query: ByteArray): ByteArray {
    val answer = askInOrder(overTls, query) ?: if (tlsFailed()) askInOrder(overHttps, query) else null
    if (answer != null) return answer
    retryAll()
    throw IOException("No resolver answers")
  }

  private fun askInOrder(indices: IntRange, query: ByteArray): ByteArray? {
    val order = synchronized(this) {
      (indices.filter { states[it].state == State.PASSED } + indices.filter { states[it].state == State.UNKNOWN })
        .map { it to states[it].round }
    }
    for ((index, round) in order) {
      val answer = ask(index, query, Timeouts.QUERY)
      if (answer != null) {
        if (rcode(answer) == Dns.SERVFAIL) probeNow(index)
        return answer
      }
      failedQuery(index, round)
    }
    return null
  }

  private fun tlsFailed() = synchronized(this) { overTls.all { states[it].state == State.FAILED } }

  // One failed query takes the resolver out of the order only until a probe passes again: the
  // first one starts at once. A query that started before the last change says nothing of now.
  private fun failedQuery(index: Int, round: Int) {
    synchronized(this) {
      val resolver = states[index]
      if (resolver.round != round) return
      resolver.state = State.FAILED
      resolver.failures = 0
    }
    probeNow(index)
    probeHttps()
  }

  // Once every resolver has failed over DNS over TLS. One that failed over HTTPS too has its own plan.
  private fun probeHttps() {
    synchronized(this) { overHttps.filter { states[it].state == State.UNKNOWN } }.forEach(::probeNow)
  }

  // Every resolver failed: an outage would otherwise leave the filter without DNS until the next
  // planned probes. The query that found it does not wait. At most every 3 seconds for a minute, then
  // every 10 seconds, and only when an app asks for a name or flust shows the filter: a phone left
  // alone tries nothing more than the planned probes.
  private fun retryAll() {
    val due = synchronized(this) {
      val time = now()
      val since = downSince ?: time.also { downSince = it }
      val wait = if (time - since < SOON_FOR_MILLIS) SOON_MILLIS else LATER_MILLIS
      val last = lastRetry
      (last == null || time - last >= wait).also { if (it) lastRetry = time }
    }
    if (due) resolvers.indices.forEach(::probeNow)
  }

  // Null when the resolver failed, whatever the error: an unchecked exception from the TLS stack
  // counts as a failure like any other, rather than ending the query or the probe.
  private fun ask(index: Int, query: ByteArray, timeouts: Timeouts): ByteArray? =
    try {
      resolvers[index].exchange(query, timeouts).takeUnless { rcode(it) == Dns.REFUSED }
    } catch (failed: Exception) {
      null
    }

  // A probe asks for the root's name servers, which every working resolver knows: it passes on
  // NOERROR with at least one NS record, and fails on anything else, SERVFAIL, NXDOMAIN, REFUSED
  // or an empty answer included. None goes over HTTPS while DNS over TLS may still work.
  private fun probeNow(index: Int) {
    val started = synchronized(this) {
      if (index in overHttps && !tlsFailed()) return
      val resolver = states[index]
      if (resolver.probing == resolver.round) return
      resolver.probing = resolver.round
      resolver.plan++
      resolver.round
    }
    background.run {
      var passed = false
      try {
        val query = Dns.query(Random.nextInt(0x10000), ".", Dns.TYPE_NS)
        val answer = ask(index, query, Timeouts.PROBE)
        passed = answer != null && !Dns.records(answer, query, Dns.TYPE_NS).isNullOrEmpty()
      } catch (failed: Exception) {
        passed = false
      } finally {
        probed(index, passed, started)
      }
    }
  }

  // A failed probe plans the next one: after 30 s, 2 min and 10 min, then every hour. One that passes
  // over DNS over TLS ends the way through HTTPS. The first one that passes over HTTPS has DNS over TLS
  // tried again now: after a long outage, its next probe may be planned an hour away.
  private fun probed(index: Int, passed: Boolean, started: Int) {
    var next: Pair<Long, Int>? = null
    var tlsAgain = false
    synchronized(this) {
      val resolver = states[index]
      if (resolver.probing == started) resolver.probing = null
      if (started != resolver.round) return
      if (passed) {
        tlsAgain = index in overHttps && overHttps.none { states[it].state == State.PASSED }
        if (tlsAgain) overTls.forEach { states[it].failures = 0 }
        if (index in overTls) overHttps.forEach { states[it].forget() }
        resolver.state = State.PASSED
        resolver.failures = 0
        silent = false
        downSince = null
        lastRetry = null
      } else {
        resolver.state = State.FAILED
        val delay = RETRY_DELAYS.getOrElse(resolver.failures) { HOUR }
        resolver.failures++
        if (states.all { it.state == State.FAILED && it.failures > 0 }) silent = true
        next = delay to ++resolver.plan
      }
    }
    if (tlsAgain) overTls.forEach(::probeNow)
    if (passed && index in overTls) overHttps.forEach { resolvers[it].closeIdle() }
    next?.let { (delay, plan) ->
      background.schedule(delay) {
        if (synchronized(this) { states[index].plan == plan }) probeNow(index)
      }
      probeHttps()
    }
  }

  private fun rcode(answer: ByteArray): Int? =
    if (answer.size >= Dns.HEADER_BYTES) Dns.u16(answer, 2) and 0x000f else null

  private companion object {
    val RETRY_DELAYS = listOf(30_000L, 120_000L, 600_000L)
    const val HOUR = 3_600_000L
    const val SOON_MILLIS = 3_000L
    const val LATER_MILLIS = 10_000L
    const val SOON_FOR_MILLIS = 60_000L
  }
}
