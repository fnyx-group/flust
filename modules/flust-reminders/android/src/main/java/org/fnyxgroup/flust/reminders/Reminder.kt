package org.fnyxgroup.flust.reminders

// One planned notification. A floating reminder keeps its wall time when the time zone changes
// and is converted again with the current zone; a fixed one keeps its instant.
data class Reminder(
  val id: Int,
  val body: String,
  val route: String,
  val wall: WallTime,
  val floating: Boolean,
  val at: Long,
)

// When each stored reminder should fire now, in order. Reminders whose time has passed, such as
// while the phone was off, are dropped rather than delivered late and all at once.
fun upcoming(reminders: List<Reminder>, now: Long, offsetAt: OffsetAt): List<Pair<Reminder, Long>> =
  reminders
    .map { reminder -> reminder to instantOf(reminder, offsetAt) }
    .filter { (_, instant) -> instant > now }
    .sortedBy { (_, instant) -> instant }

fun instantOf(reminder: Reminder, offsetAt: OffsetAt): Long =
  if (reminder.floating) reminder.wall.toInstant(offsetAt) else reminder.at

// The delivered reminder, taken off the stored list. It is returned even when the list cannot be
// written, so its notification is still shown: it is past, and the next plan or restore drops it.
// Only that one goes: alarms are inexact and Doze batches them, so another one already past may still
// be on its way, and needs its text.
fun deliver(
  reminders: List<Reminder>,
  id: Int,
  write: (List<Reminder>) -> Unit,
): Reminder? {
  val reminder = reminders.find { it.id == id } ?: return null
  try {
    write(reminders.filter { it.id != id })
  } catch (error: Exception) {
    // An exception would crash the app in the background, and the notification would be lost.
  }
  return reminder
}
