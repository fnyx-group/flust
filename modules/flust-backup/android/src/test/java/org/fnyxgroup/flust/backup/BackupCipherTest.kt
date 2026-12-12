package org.fnyxgroup.flust.backup

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class BackupCipherTest {
  private val fake = FakeArgon2id()
  private val cipher = BackupCipher(fake.argon2id)

  private val passphrase = "le chat dort sur le radiateur"

  private fun sealed(length: Int, passphrase: String = this.passphrase): ByteArray = cipher.seal(passphrase, content(length))

  private fun assertRefused(file: ByteArray) {
    assertThrows(WrongPassphraseOrDamagedException::class.java) { cipher.open(passphrase, file) }
  }

  private fun assertNotABackupWithoutDerivation(file: ByteArray) {
    val before = fake.passwords.size
    assertThrows(NotABackupException::class.java) { cipher.open(passphrase, file) }
    assertEquals(before, fake.passwords.size)
  }

  @Test
  fun `opens what it sealed, at every length around a chunk`() {
    for (length in listOf(1, 2, PLAIN - 1, PLAIN, PLAIN + 1, 3 * PLAIN, 3 * PLAIN + 7)) {
      val file = sealed(length)
      assertEquals(BackupFormat.HEADER_BYTES + length + BackupFormat.chunkCount(length) * 28, file.size)
      assertArrayEquals(content(length), cipher.open(passphrase, file))
    }
  }

  @Test
  fun `writes the signature, the current version and a new salt and new nonces at each backup`() {
    val first = sealed(100)
    val second = sealed(100)

    assertEquals(25, BackupFormat.HEADER_BYTES)
    assertArrayEquals(SIGNATURE, first.copyOfRange(0, 8))
    assertEquals(BackupFormat.CURRENT_VERSION.toByte(), first[8])
    assertFalse(first.copyOfRange(9, 25).contentEquals(second.copyOfRange(9, 25)))
    assertFalse(first.contentEquals(second))
  }

  @Test
  fun `refuses a file without the signature before any derivation`() {
    val file = sealed(100)
    for (position in 0 until BackupFormat.SIGNATURE_BYTES) {
      val changed = file.copyOf()
      changed[position] = (changed[position].toInt() xor 1).toByte()

      assertNotABackupWithoutDerivation(changed)
    }
    // A backup of the first builds, without the signature, and text that is not a backup.
    assertNotABackupWithoutDerivation(file.copyOfRange(BackupFormat.SIGNATURE_BYTES, file.size))
    assertNotABackupWithoutDerivation("flust".toByteArray())
    assertNotABackupWithoutDerivation("flustbak".toByteArray())
    assertNotABackupWithoutDerivation("I like big flustbak files".toByteArray())
  }

  @Test
  fun `refuses a wrong passphrase`() {
    val file = sealed(1000)

    assertThrows(WrongPassphraseOrDamagedException::class.java) { cipher.open("le chien dort sur le radiateur", file) }
  }

  @Test
  fun `gives the same key to the same words typed with combining accents`() {
    val file = cipher.seal("un éléphant rose à vélo", content(50))

    assertArrayEquals(content(50), cipher.open("un éléphant rose à vélo", file))
  }

  @Test
  fun `refuses a version it does not know before any derivation`() {
    val zero = sealed(100)
    zero[BackupFormat.VERSION_OFFSET] = 0
    // No flust wrote a version 0: a newer flust cannot have made it.
    assertNotABackupWithoutDerivation(zero)
    for (version in listOf(2, 255)) {
      val file = sealed(100)
      file[BackupFormat.VERSION_OFFSET] = version.toByte()
      val before = fake.passwords.size

      val refused = assertThrows(UnknownVersionException::class.java) { cipher.open(passphrase, file) }

      assertEquals(version, refused.version)
      assertEquals(before, fake.passwords.size)
    }
  }

  @Test
  fun `refuses a file too short for a backup before any derivation`() {
    val file = sealed(PLAIN + 10)

    assertNotABackupWithoutDerivation(ByteArray(0))
    assertNotABackupWithoutDerivation(file.copyOf(1))
    assertNotABackupWithoutDerivation(file.copyOf(BackupFormat.VERSION_OFFSET + 1))
    assertNotABackupWithoutDerivation(file.copyOf(BackupFormat.HEADER_BYTES))
    assertNotABackupWithoutDerivation(file.copyOf(BackupFormat.HEADER_BYTES + BackupFormat.OVERHEAD_BYTES))
    // Cut inside the nonce or the tag of the last chunk.
    assertNotABackupWithoutDerivation(file.copyOf(BackupFormat.HEADER_BYTES + CHUNK + 5))
    assertNotABackupWithoutDerivation(file.copyOf(BackupFormat.HEADER_BYTES + CHUNK + BackupFormat.OVERHEAD_BYTES))
  }

  @Test
  fun `knows no backup with more than 1 GiB of content`() {
    val chunks = BackupFormat.MAX_PLAIN_BYTES / PLAIN
    val largest = BackupFormat.HEADER_BYTES + chunks * CHUNK

    assertEquals(BackupFormat.MAX_PLAIN_BYTES, BackupFormat.plainLength(largest))
    assertNull(BackupFormat.plainLength(largest + BackupFormat.OVERHEAD_BYTES + 1))
    assertNull(BackupFormat.plainLength(Int.MAX_VALUE))
  }

  @Test
  fun `refuses a file cut after a chunk`() {
    val file = sealed(2 * PLAIN + 10)

    assertRefused(file.copyOf(BackupFormat.HEADER_BYTES + CHUNK))
    assertRefused(file.copyOf(BackupFormat.HEADER_BYTES + 2 * CHUNK))
  }

  @Test
  fun `refuses a file cut inside its last chunk`() {
    val file = sealed(PLAIN + 100)

    assertRefused(file.copyOf(file.size - 1))
    assertRefused(file.copyOf(file.size - 50))
  }

  @Test
  fun `refuses a file with a byte changed anywhere`() {
    val file = sealed(PLAIN + 100)
    val secondChunk = BackupFormat.HEADER_BYTES + CHUNK
    for (position in listOf(9, 24, 25, 38, 100, secondChunk - 1, secondChunk + 3, file.size - 1)) {
      val changed = file.copyOf()
      changed[position] = (changed[position].toInt() xor 1).toByte()

      assertRefused(changed)
    }
  }

  @Test
  fun `refuses chunks that are swapped, repeated or added`() {
    val file = sealed(3 * PLAIN)
    val header = file.copyOfRange(0, BackupFormat.HEADER_BYTES)
    val chunks = (0 until 3).map { file.copyOfRange(BackupFormat.HEADER_BYTES + it * CHUNK, BackupFormat.HEADER_BYTES + (it + 1) * CHUNK) }

    assertRefused(header + chunks[1] + chunks[0] + chunks[2])
    assertRefused(header + chunks[0] + chunks[0] + chunks[2])
    assertRefused(header + chunks[0] + chunks[1] + chunks[2] + chunks[2])
    // The last chunk without the one before it.
    assertRefused(header + chunks[0] + chunks[2])
  }

  @Test
  fun `refuses a chunk taken from another backup under the same key`() {
    val sealer = BackupCipher(fake.argon2id)
    val otherHeader = BackupFormat.header(1, ByteArray(16) { 9 })
    val ours = sealer.sealWithKey(HEADER, KEY, content(2 * PLAIN))
    val theirs = sealer.sealWithKey(otherHeader, KEY, content(2 * PLAIN))
    val mixed = ours.copyOfRange(0, BackupFormat.HEADER_BYTES + CHUNK) + theirs.copyOfRange(BackupFormat.HEADER_BYTES + CHUNK, theirs.size)

    assertThrows(WrongPassphraseOrDamagedException::class.java) { sealer.openWithKey(mixed, KEY) }
    assertArrayEquals(content(2 * PLAIN), sealer.openWithKey(ours, KEY))
  }

  @Test
  fun `refuses an empty passphrase and an empty backup`() {
    assertThrows(IllegalArgumentException::class.java) { cipher.seal("", content(10)) }
    assertThrows(IllegalArgumentException::class.java) { cipher.seal(passphrase, ByteArray(0)) }
    assertThrows(IllegalArgumentException::class.java) { cipher.open("", sealed(10)) }
  }
}
