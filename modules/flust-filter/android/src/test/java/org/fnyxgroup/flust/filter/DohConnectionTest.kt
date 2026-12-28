package org.fnyxgroup.flust.filter

import org.fnyxgroup.flust.filter.TestHttp2.ACK
import org.fnyxgroup.flust.filter.TestHttp2.CONTINUATION
import org.fnyxgroup.flust.filter.TestHttp2.DATA
import org.fnyxgroup.flust.filter.TestHttp2.END_HEADERS
import org.fnyxgroup.flust.filter.TestHttp2.END_STREAM
import org.fnyxgroup.flust.filter.TestHttp2.GOAWAY
import org.fnyxgroup.flust.filter.TestHttp2.HEADERS
import org.fnyxgroup.flust.filter.TestHttp2.OK
import org.fnyxgroup.flust.filter.TestHttp2.PING
import org.fnyxgroup.flust.filter.TestHttp2.PUSH_PROMISE
import org.fnyxgroup.flust.filter.TestHttp2.RST_STREAM
import org.fnyxgroup.flust.filter.TestHttp2.SETTINGS
import org.fnyxgroup.flust.filter.TestHttp2.WINDOW_UPDATE
import org.fnyxgroup.flust.filter.TestHttp2.answer
import org.fnyxgroup.flust.filter.TestHttp2.bytes
import org.fnyxgroup.flust.filter.TestHttp2.field
import org.fnyxgroup.flust.filter.TestHttp2.frame
import org.fnyxgroup.flust.filter.TestHttp2.headers
import org.fnyxgroup.flust.filter.TestHttp2.hex
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.IOException
import java.io.InputStream
import kotlin.random.Random

class DohConnectionTest {
  private val sent = ByteArrayOutputStream()
  private val query = TestData.query("example.org", id = 0x1234)

  // What a resolver answers: the ID it got, which is 0.
  private val message = TestData.response(query, listOf(Triple(Dns.TYPE_A, 60L, bytes(9, 9, 9, 9)))).also {
    it[0] = 0
    it[1] = 0
  }
  private val expected = message.copyOf().also { query.copyInto(it, endIndex = 2) }
  private val settings = frame(SETTINGS)

  private fun connection(vararg received: ByteArray) = connection(ByteArrayInputStream(received.fold(ByteArray(0), ByteArray::plus)))

  private fun connection(input: InputStream, readTimeout: (Int) -> Unit = {}) =
    DohConnection(input, sent, "dns.quad9.net", Closeable {}, readTimeout)

  private fun refuses(vararg received: ByteArray) {
    assertThrows(IOException::class.java) { connection(settings, *received).exchange(query) }
  }

  // Every byte, so that nothing that tells of the phone or of the app can join the request unseen.
  @Test
  fun sendsNothingButTheRequestThatRfc8484AsksFor() {
    connection(settings, answer(message)).exchange(query)

    val type = "application/dns-message".toByteArray()
    assertArrayEquals(TestHttp2.PREFACE, sent.toByteArray().copyOf(TestHttp2.PREFACE.size))
    val frames = TestHttp2.readAll(sent.toByteArray().drop(TestHttp2.PREFACE.size).toByteArray())
    assertEquals(listOf(SETTINGS, WINDOW_UPDATE, HEADERS, DATA, SETTINGS), frames.map { it.type })
    assertArrayEquals(hex("000100000000" + "000200000000"), frames[0].payload)
    assertArrayEquals(
      bytes(0x83, 0x87) +
        bytes(0x04, 10) + "/dns-query".toByteArray() +
        bytes(0x01, 13) + "dns.quad9.net".toByteArray() +
        bytes(0x0f, 0x10, type.size) + type +
        bytes(0x0f, 0x04, type.size) + type,
      frames[2].payload,
    )
    assertArrayEquals(bytes(0, 0) + query.drop(2), frames[3].payload)
    assertEquals(END_STREAM, frames[3].flags)
    assertEquals(listOf(1, 1), listOf(frames[2].stream, frames[3].stream))
    assertEquals(ACK, frames[4].flags)
  }

  @Test
  fun givesTheAnswerWithTheIdOfTheQuery() {
    assertArrayEquals(expected, connection(settings, answer(message)).exchange(query))
    assertEquals(0x1234, TestData.u16(query, 0))
  }

  @Test
  fun asksAgainOnTheSameConnection() {
    val connection = connection(settings, answer(message), answer(message, stream = 3), answer(message, stream = 5))
    repeat(3) { assertArrayEquals(expected, connection.exchange(query)) }

    val frames = TestHttp2.readAll(sent.toByteArray().drop(TestHttp2.PREFACE.size).toByteArray())
    assertEquals(listOf(1, 3, 5), frames.filter { it.type == HEADERS }.map { it.stream })
    assertEquals(1, frames.count { it.type == WINDOW_UPDATE })
    assertTrue(connection.reusable)
  }

  // The headers as each resolver sent them on 2026-12-28, and the empty frame that ends the content of
  // Cloudflare.
  @Test
  fun readsWhatEachResolverSends() {
    val quad9 = hex("20880f10901d75d0620d263d4c495216a4a840e62f0f0d0239370f05012a")
    val dnssb = hex("20886196d07abe9413ca5f29141004e2817ae36cdc6df53168df5f901d75d0620d263d4c495216a4a840e62f5c023934")
    val cloudflare = hex(
      "20880f1296d07abe9413ca5f29141004e2817ae36d5c0014c5a37f0f10901d75d0620d263d4c495216a4a840e62f0f0d0236310f05012a",
    )

    for (headers in listOf(quad9, dnssb)) {
      assertArrayEquals(expected, connection(settings, answer(message, headers = headers)).exchange(query))
    }
    val split = connection(
      settings,
      frame(HEADERS, END_HEADERS, 1, cloudflare),
      frame(DATA, 0, 1, message),
      frame(DATA, END_STREAM, 1),
    )
    assertArrayEquals(expected, split.exchange(query))
  }

  @Test
  fun readsEveryFormThatHttp2Allows() {
    val padded = 0x8
    val priority = 0x20
    val received = listOf(
      // Settings, a ping and more room, between the frames of an answer cut in pieces, with padding.
      frame(HEADERS, padded or priority, 1, bytes(2, 0, 0, 0, 0, 9) + OK.copyOf(3) + bytes(0, 0)) +
        frame(CONTINUATION, 0, 1, OK.copyOfRange(3, 6)) +
        frame(CONTINUATION, END_HEADERS, 1, OK.copyOfRange(6, OK.size)) +
        frame(PING, 0, 0, ByteArray(8) { 7 }) +
        frame(DATA, padded, 1, bytes(3) + message.copyOf(5) + ByteArray(3)) +
        frame(WINDOW_UPDATE, 0, 0, bytes(0, 0, 1, 0)) +
        frame(SETTINGS, 0, 0, bytes(0, 3, 0, 0, 0, 100)) +
        frame(DATA, END_STREAM, 1, message.copyOfRange(5, message.size)),
      // Headers after the content, a frame of a type to come, and the end of an older query.
      frame(HEADERS, END_HEADERS, 1, headers()) +
        frame(RST_STREAM, 0, 99, ByteArray(4)) +
        frame(0x42, 0xff, 7, ByteArray(20)) +
        frame(DATA, 0, 1, message) +
        frame(HEADERS, END_HEADERS or END_STREAM, 1, bytes(0, 1, 'a'.code, 1, 'b'.code)),
    )
    for (frames in received) {
      sent.reset()
      assertArrayEquals(expected, connection(settings, frames).exchange(query))
      val pings = TestHttp2.readAll(sent.toByteArray().drop(TestHttp2.PREFACE.size).toByteArray()).filter { it.type == PING }
      assertEquals(if (frames === received[0]) listOf(List(8) { 7.toByte() }) else emptyList(), pings.map { it.payload.toList() })
      assertTrue(pings.all { it.flags == ACK })
    }
  }

  @Test
  fun refusesAnyAnswerButA200WithADnsMessage() {
    for (status in listOf("201", "204", "206", "301", "302", "307", "308", "400", "403", "429", "500", "503", "100", "20")) {
      refuses(answer(message, headers = headers(status = status)))
    }
    // The other statuses of the table: 204, 206, 304, 400, 404 and 500.
    for (index in 9..14) refuses(answer(message, headers = bytes(0x80 or index) + field(31, "application/dns-message")))
    for (type in listOf("text/html", "application/dns-json", "application/dns-message; charset=utf-8", "")) {
      refuses(answer(message, headers = headers(type = type)))
    }
    refuses(answer(message, headers = headers(type = null)))
    refuses(answer(message, headers = field(31, "application/dns-message")))
    refuses(answer(message, headers = ByteArray(0)))
    refuses(answer(message, headers = headers() + bytes(0x89)))
    // Twice the same field, a compressed content, a compressed value that says something else.
    refuses(answer(message, headers = headers() + headers()))
    refuses(answer(message, headers = headers() + field(26, "gzip")))
    refuses(answer(message, headers = bytes(0x08, 0x82, 0x10, 0x02) + field(31, "application/dns-message")))
    // A redirect, followed nowhere: the location is not read.
    refuses(answer(message, headers = headers(status = "302") + field(46, "https://doh.example/dns-query")))
  }

  // A name can be spelled out, as it is or compressed, instead of given by its place in the table.
  @Test
  fun readsTheNamesThatAreSpelledOut() {
    fun spelled(name: String, value: String) =
      bytes(0, name.length) + name.toByteArray() + bytes(value.length) + value.toByteArray()

    fun compressed(name: String, value: String) = hex(name).let { bytes(0, 0x80 or it.size) + it } +
      bytes(value.length) + value.toByteArray()
    val type = "application/dns-message"
    val status = listOf(spelled(":status", "200"), compressed("b8848d36a3", "200"))
    val contentType = listOf(spelled("content-type", type), compressed("21ea496a4ac9f5597f", type))
    val encoding = listOf(spelled("content-encoding", "gzip"), compressed("21ea496a4ac5a88790d54d", "gzip"))
    for (form in 0..1) {
      val headers = status[form] + contentType[form]
      assertArrayEquals(expected, connection(settings, answer(message, headers = headers)).exchange(query))
      for (again in listOf(status, contentType, encoding)) refuses(answer(message, headers = headers() + again[form]))
    }
    refuses(answer(message, headers = spelled(":status", "302") + contentType[0]))
    refuses(answer(message, headers = status[0] + spelled("content-type", "text/html")))
  }

  @Test
  fun refusesHeadersThatItCannotRead() {
    // A table that was refused, an entry of that table, the entry 0, and lengths past the end.
    for (bad in listOf(
      bytes(0x3f, 0xe1, 0x1f),
      bytes(0xbe),
      bytes(0x80),
      bytes(0x7f, 0x20, 0),
      bytes(0, 0x7f),
      bytes(0, 5, 1),
      bytes(0x0f),
    )) {
      refuses(answer(message, headers = headers() + bad))
    }
    // A number without an end.
    refuses(answer(message, headers = headers() + bytes(0, 0x7f) + ByteArray(9) { -1 }))
  }

  @Test
  fun refusesAFrameOutOfPlace() {
    // Each is followed by the right answer, which must not be read.
    fun refusesBefore(vararg received: ByteArray) = refuses(*received, answer(message))
    refusesBefore(frame(DATA, END_STREAM, 1, message))
    refusesBefore(frame(HEADERS, END_HEADERS, 3, OK))
    refuses(frame(HEADERS, END_HEADERS, 3, OK), frame(DATA, END_STREAM, 1, message))
    refusesBefore(frame(HEADERS, END_HEADERS, 1, OK), frame(DATA, END_STREAM, 3, message))
    refusesBefore(frame(HEADERS, 0, 1, OK), frame(DATA, END_STREAM, 1, message))
    refusesBefore(frame(HEADERS, 0, 1, OK), frame(CONTINUATION, END_HEADERS, 3))
    refusesBefore(frame(CONTINUATION, END_HEADERS, 1, OK))
    refusesBefore(frame(PUSH_PROMISE, END_HEADERS, 1, OK))
    refusesBefore(frame(RST_STREAM, 0, 1, ByteArray(4)))
    refusesBefore(frame(HEADERS, END_HEADERS, 1, OK), frame(DATA, 0x8 or END_STREAM, 1, bytes(5, 1)))
    refusesBefore(frame(WINDOW_UPDATE, 0, 0, bytes(1)))
    refusesBefore(frame(HEADERS, END_HEADERS or END_STREAM, 1, OK))
    // The connection ends in the middle.
    refuses(frame(HEADERS, END_HEADERS, 1, OK), frame(DATA, 0, 1, message))
    refuses(frame(HEADERS, END_HEADERS, 1, OK).copyOf(12))
  }

  // Something else than HTTP/2 answers on the port.
  @Test
  fun refusesAConnectionThatDoesNotStartWithSettings() {
    for (first in listOf(answer(message), frame(SETTINGS, ACK), "HTTP/1.1 200 OK\r\n\r\n".toByteArray(), frame(PING))) {
      assertThrows(IOException::class.java) { connection(first, settings, answer(message)).exchange(query) }
    }
  }

  @Test
  fun refusesAnAnswerToSomethingElse() {
    refuses(answer(message.copyOf().also { it[1] = 1 }))
    refuses(answer(message.copyOf(11)))
    refuses(answer(ByteArray(0)))
  }

  @Test
  fun boundsWhatItReads() {
    val part = frame(DATA, 0, 1, ByteArray(16_384))
    refuses(frame(HEADERS, END_HEADERS, 1, OK), part, part, part, part, frame(DATA, END_STREAM, 1))
    refuses(frame(HEADERS, END_HEADERS, 1, OK), frame(DATA, END_STREAM, 1, ByteArray(16_385)))
    // Fields without a name or a value, that would all be read.
    val empty = Array(5) { frame(CONTINUATION, 0, 1, ByteArray(16_383)) }
    refuses(frame(HEADERS, 0, 1, OK), *empty, frame(CONTINUATION, END_HEADERS, 1), frame(DATA, END_STREAM, 1, message))
    // The longest DNS message there is.
    val longest = message + ByteArray(0xffff - message.size)
    val frames = longest.toList().chunked(16_384).map { frame(DATA, 0, 1, it.toByteArray()) }.toTypedArray()
    val connection = connection(settings, frame(HEADERS, END_HEADERS, 1, OK), *frames, frame(DATA, END_STREAM, 1))
    assertEquals(0xffff, connection.exchange(query).size)
  }

  @Test
  fun givesEachReadTheBudgetOfTheQuery() {
    val budgets = mutableListOf<Int>()
    val connection = connection(ByteArrayInputStream(settings + answer(message) + answer(message, stream = 3))) { budgets += it }
    connection.exchange(query, readMillis = 5_000)
    connection.exchange(query, readMillis = 3_000)

    assertEquals(listOf(5_000, 3_000), budgets)
  }

  // Each answer to a ping or to settings is a write, which waits for as long as the resolver reads nothing.
  @Test
  fun answersAFewPingsAndSettingsForEachQueryAndNoMore() {
    val ping = frame(PING, 0, 0, ByteArray(8))
    fun pings(count: Int) = Array(count) { ping }
    val connection = connection(settings, *pings(15), answer(message), *pings(16), answer(message, stream = 3))
    repeat(2) { assertArrayEquals(expected, connection.exchange(query)) }

    refuses(*pings(16), answer(message))
    refuses(*Array(16) { settings }, answer(message))
    // A ping has 8 bytes: a longer one would have the phone send as much back.
    for (size in listOf(0, 7, 9, 16_000)) refuses(frame(PING, 0, 0, ByteArray(size)), answer(message))
  }

  // Two ends that answer each other's acknowledgements would never stop.
  @Test
  fun answersNoAcknowledgement() {
    connection(settings, frame(SETTINGS, ACK), frame(PING, ACK, 0, ByteArray(8)), answer(message)).exchange(query)

    val frames = TestHttp2.readAll(sent.toByteArray().drop(TestHttp2.PREFACE.size).toByteArray())
    assertEquals(listOf(SETTINGS, WINDOW_UPDATE, HEADERS, DATA, SETTINGS), frames.map { it.type })
  }

  @Test
  fun leavesAConnectionThatTheResolverIsClosing() {
    // It answers what it took, the query included, then closes.
    val closing = connection(settings, frame(GOAWAY, 0, 0, bytes(0, 0, 0, 1, 0, 0, 0, 0)), answer(message))
    assertArrayEquals(expected, closing.exchange(query))
    assertFalse(closing.reusable)
    // It did not take the query.
    refuses(frame(GOAWAY, 0, 0, ByteArray(8)), answer(message))
  }

  @Test
  fun sendsALongQueryInSeveralFramesAndNeverMoreThanTheResolverTakes() {
    val long = query + ByteArray(40_000 - query.size)
    val connection = connection(settings, answer(message), answer(message, stream = 3))
    connection.exchange(long)

    val content = TestHttp2.readAll(sent.toByteArray().drop(TestHttp2.PREFACE.size).toByteArray()).filter { it.type == DATA }
    assertEquals(listOf(16_384, 16_384, 7_232), content.map { it.payload.size })
    assertEquals(listOf(0, 0, END_STREAM), content.map { it.flags })
    // 25,535 bytes are left, and the resolver gave no more room.
    assertThrows(IOException::class.java) { connection.exchange(long) }
    // It gives more as it reads, and what it gives to one query alone is not for the next.
    val room = bytes(0, 0, 0x9c, 0x40)
    val fed = connection(settings, frame(WINDOW_UPDATE, 0, 0, room), answer(message), answer(message, stream = 3))
    repeat(2) { assertArrayEquals(expected, fed.exchange(long)) }
    val starved = connection(settings, frame(WINDOW_UPDATE, 0, 1, room), answer(message), answer(message, stream = 3))
    starved.exchange(long)
    assertThrows(IOException::class.java) { starved.exchange(long) }
    assertThrows(IOException::class.java) { connection().exchange(ByteArray(0x10000)) }
    assertThrows(IOException::class.java) { connection().exchange(ByteArray(3)) }
  }

  // What the resolver sends may fail the query, with an IOException, and do nothing else.
  @Test
  fun failsOnAnyInputWithAnIoException() {
    val samples = listOf(
      settings + answer(message),
      settings + frame(HEADERS, 0x28, 1, bytes(1, 0, 0, 0, 0, 0) + OK.copyOf(4) + bytes(0)) +
        frame(CONTINUATION, END_HEADERS, 1, OK.copyOfRange(4, OK.size)) + frame(DATA, 0, 1, message) + frame(DATA, END_STREAM, 1),
      settings + frame(GOAWAY, 0, 0, bytes(0, 0, 0, 1)) + frame(PING, 0, 0, ByteArray(8)) + answer(message, headers = headers()),
    )
    for (seed in 1..5) {
      val random = Random(seed)
      repeat(20_000) { step ->
        val input = samples.random(random).copyOf()
        repeat(random.nextInt(1, 4)) { input[random.nextInt(input.size)] = random.nextInt().toByte() }
        val cut = if (random.nextInt(4) == 0) input.copyOf(random.nextInt(input.size)) else input
        sent.reset()
        try {
          assertArrayEquals(query.copyOf(2), connection(cut).exchange(query).copyOf(2))
        } catch (refused: IOException) {
        } catch (error: Exception) {
          throw AssertionError("seed $seed, step $step: ${cut.joinToString("") { "%02x".format(it) }}", error)
        }
      }
    }
  }
}
