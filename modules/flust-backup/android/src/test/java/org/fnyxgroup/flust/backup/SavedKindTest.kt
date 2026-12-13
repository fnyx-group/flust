package org.fnyxgroup.flust.backup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class SavedKindTest {
  @Test
  fun `gives each kind of file its type`() {
    assertEquals("application/octet-stream", SavedKind.of("backup").mimeType)
    assertEquals("application/json", SavedKind.of("export").mimeType)
  }

  @Test
  fun `refuses a kind it does not know`() {
    for (kind in listOf("", "Backup", "text/plain", "application/json")) {
      assertThrows(IllegalArgumentException::class.java) { SavedKind.of(kind) }
    }
  }
}
