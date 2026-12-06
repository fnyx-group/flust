package org.fnyxgroup.flust.video

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test
import java.security.MessageDigest

// The vectors of test/fixtures/video-format.tsv, which fix the format on both platforms.
class VideoVectorsTest {
  private fun vectors(kind: String): List<List<String>> {
    val text = javaClass.getResource("/video-format.tsv")?.readText()
      ?: error("video-format.tsv is missing from the test resources")
    return text.lines().map { it.split('\t') }.filter { it[0] == kind }.also { check(it.isNotEmpty()) }
  }

  @Test
  fun sealsAndOpensEveryChunkAsTheVectors() {
    for ((_, number, last, nonce, length, stored) in vectors("chunk")) {
      val plain = video(length.toInt())
      val sealed = VideoCipher(VERSION, KEY, ID, CountingRandom(nonce.toInt()))
        .seal(number.toLong(), last == "1", plain, plain.size)
      assertEquals(stored, sealed.hex())
      assertArrayEquals(plain, cipher().open(number.toLong(), last == "1", sealed))
    }
  }

  @Test
  fun writesEveryFileAsTheVectors() {
    for ((_, length, storedLength, hash) in vectors("file")) {
      val stored = store(video(length.toInt()), VideoCipher(VERSION, KEY, ID, CountingRandom()))
      assertEquals(storedLength.toInt(), stored.size)
      assertEquals(hash, MessageDigest.getInstance("SHA-256").digest(stored).hex())
    }
  }

  private operator fun List<String>.component6(): String = this[5]
}
