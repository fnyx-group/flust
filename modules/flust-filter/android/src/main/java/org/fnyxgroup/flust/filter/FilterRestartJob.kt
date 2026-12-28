package org.fnyxgroup.flust.filter

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.PersistableBundle

// Brings the filter back after Android or the manufacturer killed flust, as a safety net behind
// the foreground service (docs/decisions/0047-filter-foreground-service.md). Jobs survive a kill,
// not a force stop. A one-off job runs a few seconds after flust leaves recents, a second after
// a crash, half a minute after a reboot when another VPN had the place, and a periodic one covers kills
// that nothing announces.
class FilterRestartJob : JobService() {
  override fun onStartJob(params: JobParameters): Boolean {
    val trigger = params.extras.getString(EXTRA_TRIGGER) ?: TRIGGER_PERIODIC
    if (trigger == TRIGGER_BOOT) restartAtStartup(this, "job-$trigger") else restartIfNeeded(this, "job-$trigger")
    return false
  }

  override fun onStopJob(params: JobParameters): Boolean = false

  companion object {
    private const val SOON_JOB = 0x464c01
    private const val PERIODIC_JOB = 0x464c02
    private const val EXTRA_TRIGGER = "trigger"
    private const val TRIGGER_PERIODIC = "periodic"
    private const val TRIGGER_BOOT = "boot"
    private const val SOON_DELAY_MILLIS = 3_000L
    private const val SOON_DEADLINE_MILLIS = 15_000L
    private const val PERIOD_MILLIS = 15 * 60 * 1_000L

    // Other VPN apps also start on the end of the boot, which Android does not tell every app at the
    // same moment, and then need a few seconds to connect. One that connects within this time shows
    // among the networks, and keeps its place.
    private const val BOOT_WAIT_MILLIS = 30_000L

    fun scheduleSoon(context: Context, trigger: String, delayMillis: Long = SOON_DELAY_MILLIS) {
      val job = JobInfo.Builder(SOON_JOB, ComponentName(context, FilterRestartJob::class.java))
        .setMinimumLatency(delayMillis)
        .setOverrideDeadline(delayMillis + SOON_DEADLINE_MILLIS - SOON_DELAY_MILLIS)
        .setExtras(PersistableBundle().apply { putString(EXTRA_TRIGGER, trigger) })
        .build()
      schedule(context, job, "soon after $trigger")
    }

    fun scheduleAfterBoot(context: Context) = scheduleSoon(context, TRIGGER_BOOT, BOOT_WAIT_MILLIS)

    // Kept when already pending, so that each start of the tunnel does not push the next run back.
    fun schedulePeriodic(context: Context) {
      val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
      if (scheduler.getPendingJob(PERIODIC_JOB) != null) return
      val job = JobInfo.Builder(PERIODIC_JOB, ComponentName(context, FilterRestartJob::class.java))
        .setPeriodic(PERIOD_MILLIS)
        .setPersisted(true)
        .build()
      schedule(context, job, "periodic")
    }

    fun cancelSoon(context: Context) {
      context.getSystemService(JobScheduler::class.java)?.cancel(SOON_JOB)
    }

    fun cancel(context: Context) {
      val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
      scheduler.cancel(SOON_JOB)
      scheduler.cancel(PERIODIC_JOB)
    }

    // After a reboot or an update. Settings that cannot be read are read again a few seconds later, once:
    // the periodic job takes over from there.
    fun restartAtStartup(context: Context, trigger: String) {
      val decision = restartIfNeeded(context, trigger, refused = StopReason.BOOT_DEFERRED)
      if (decision == RestartDecision.UNREADABLE) scheduleSoon(context, "unreadable-after-$trigger")
    }

    // `refused`: what to record when Android refuses the start.
    private fun restartIfNeeded(context: Context, trigger: String, refused: StopReason? = null): RestartDecision {
      val decision = RestartDecision.of(
        read = FilterConfigStore.of(context).read(),
        running = FilterStatus.running,
        place = VpnConsent.place(context),
      )
      if (decision != RestartDecision.START) {
        FilterLog.restart(context, "$trigger ${decision.event}")
        // It may have taken the place while flust was not there to be told.
        if (decision == RestartDecision.OTHER_VPN) FilterStatus.recordStop(context, StopReason.REVOKED)
        return decision
      }
      try {
        FilterVpnService.start(context, trigger)
        FilterLog.restart(context, "$trigger start accepted")
      } catch (error: Exception) {
        FilterLog.restart(context, "$trigger start refused", error)
        if (refused != null) FilterStatus.recordStop(context, refused)
      }
      return decision
    }

    private fun schedule(context: Context, job: JobInfo, label: String) {
      val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
      try {
        val scheduled = scheduler.schedule(job) == JobScheduler.RESULT_SUCCESS
        FilterLog.restart(context, "job $label ${if (scheduled) "scheduled" else "not scheduled"}")
      } catch (refused: Exception) {
        FilterLog.restart(context, "job $label not scheduled", refused)
      }
    }
  }
}
