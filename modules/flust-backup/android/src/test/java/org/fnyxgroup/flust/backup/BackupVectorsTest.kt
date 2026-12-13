package org.fnyxgroup.flust.backup

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.text.Normalizer

// The vectors of test/fixtures/backup-format.tsv, which fix the format on both platforms. The keys
// themselves need OpenSSL: scripts/argon2-check.sh checks the first one on a device.
class BackupVectorsTest {
  private fun vectors(kind: String): List<List<String>> {
    val text = javaClass.getResource("/backup-format.tsv")?.readText()
      ?: error("backup-format.tsv is missing from the test resources")
    return text.lines().map { it.split('\t') }.filter { it[0] == kind }.also { check(it.isNotEmpty()) }
  }

  @Test
  fun `seals and opens the small files as the vectors`() {
    for ((_, length, stored) in vectors("stored")) {
      val plain = content(length.toInt())
      val sealed = BackupCipher(FakeArgon2id().argon2id, CountingRandom()).sealWithKey(HEADER, KEY, plain)
      assertEquals(stored, sealed.hex())
      assertArrayEquals(plain, BackupCipher(FakeArgon2id().argon2id).openWithKey(sealed, KEY))
    }
  }

  @Test
  fun `seals and opens every file as the vectors`() {
    for ((_, length, storedLength, hash) in vectors("file")) {
      val plain = content(length.toInt())
      val sealed = BackupCipher(FakeArgon2id().argon2id, CountingRandom()).sealWithKey(HEADER, KEY, plain)
      assertEquals(storedLength.toInt(), sealed.size)
      assertEquals(hash, MessageDigest.getInstance("SHA-256").digest(sealed).hex())
      assertArrayEquals(plain, BackupCipher(FakeArgon2id().argon2id).openWithKey(sealed, KEY))
    }
  }

  @Test
  fun `derives from the passphrase in NFC and UTF-8, with the salt of the file`() {
    val keys = vectors("key")
    for ((_, typed, salt) in keys) {
      val passphrase = String(typed.unhex(), StandardCharsets.UTF_8)
      val fake = FakeArgon2id()
      val file = BackupFormat.header(1, salt.unhex()) + ByteArray(BackupFormat.OVERHEAD_BYTES + 1)

      assertThrows(WrongPassphraseOrDamagedException::class.java) { BackupCipher(fake.argon2id).open(passphrase, file) }

      val normalized = Normalizer.normalize(passphrase, Normalizer.Form.NFC)
      assertArrayEquals(normalized.toByteArray(StandardCharsets.UTF_8), fake.passwords.single())
      assertArrayEquals(salt.unhex(), fake.salts.single())
    }
    // The second passphrase was typed with combining accents: Argon2id is not given what was typed.
    val (_, typed, salt) = keys[1]
    val fake = FakeArgon2id()
    runCatching {
      BackupCipher(fake.argon2id).open(String(typed.unhex(), StandardCharsets.UTF_8), BackupFormat.header(1, salt.unhex()) + ByteArray(29))
    }
    assertNotEquals(typed, fake.passwords.single().hex())
  }
}
