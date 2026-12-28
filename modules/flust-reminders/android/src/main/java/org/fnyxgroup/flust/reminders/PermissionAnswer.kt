package org.fnyxgroup.flust.reminders

// What the app is told of the permission. `neverAsked` is true only while this phone has never shown
// the system's prompt for flust, such as after the restore of a backup made on another one: a refusal,
// even one that the system would let flust ask about again, is not that.
fun permissionAnswer(granted: Boolean, canAskAgain: Boolean, neverAsked: Boolean): Map<String, Boolean> =
  mapOf(
    "granted" to granted,
    "canAskAgain" to (!granted && canAskAgain),
    "neverAsked" to (!granted && canAskAgain && neverAsked),
  )
