package org.fnyxgroup.flust.backup

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class Argon2idTest {
  private class Call(val password: ByteArray, val salt: ByteArray, val memoryKib: Int, val passes: Int, val lanes: Int)

  private val calls = mutableListOf<Call>()

  private fun argon2id(result: Boolean = true) =
    Argon2id { password, salt, memoryKib, passes, lanes, key ->
      calls += Call(password.copyOf(), salt.copyOf(), memoryKib, passes, lanes)
      if (result) key.fill(7)
      result
    }

  @Test
  fun `passes the parameters of the format version to OpenSSL`() {
    val key = argon2id().derive("pass".toByteArray(), ByteArray(16) { 2 }, Argon2id.BACKUP_V1)

    assertArrayEquals(ByteArray(32) { 7 }, key)
    val call = calls.single()
    assertArrayEquals("pass".toByteArray(), call.password)
    assertArrayEquals(ByteArray(16) { 2 }, call.salt)
    assertEquals(65536, call.memoryKib)
    assertEquals(3, call.passes)
    assertEquals(4, call.lanes)
  }

  @Test
  fun `clears the password after a derivation`() {
    val password = "pass".toByteArray()

    argon2id().derive(password, ByteArray(16), Argon2id.BACKUP_V1)

    assertTrue(password.all { it == 0.toByte() })
  }

  @Test
  fun `clears the password and throws when the derivation fails`() {
    val password = "pass".toByteArray()

    assertThrows(Argon2idException::class.java) {
      argon2id(result = false).derive(password, ByteArray(16), Argon2id.BACKUP_V1)
    }
    assertTrue(password.all { it == 0.toByte() })
  }

  @Test
  fun `refuses a salt that is not 16 bytes long, and still clears the password`() {
    val password = "pass".toByteArray()

    assertThrows(IllegalArgumentException::class.java) {
      argon2id().derive(password, ByteArray(8), Argon2id.BACKUP_V1)
    }
    assertTrue(calls.isEmpty())
    assertTrue(password.all { it == 0.toByte() })
  }
}
