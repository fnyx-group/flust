package org.fnyxgroup.flust.filter

import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.DataInputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

// One TLS connection to the resolver, for DNS over HTTPS (RFC 8484), once DNS over TLS gets through on
// no resolver (docs/decisions/0069-filter-through-https.md). It speaks the part of HTTP/2 (RFC 9113)
// that one POST at a time needs, since Quad9 refuses HTTP/1.1. A request holds what HTTP and RFC 8484
// ask for: the method, the scheme, the name and path of the resolver, and the type of a DNS message
// twice. The ID of the query stays on the phone. Anything but a 200 with a DNS message fails, a
// redirect included, and so does anything of HTTP/2 that no resolver has a reason to send. The time an
// exchange may take as a whole is kept outside, by TimeLimit.
class DohConnection(
  input: InputStream,
  private val output: OutputStream,
  host: String,
  private val closeable: Closeable,
  private val readTimeout: (Int) -> Unit,
) : ResolverConnection {
  private class Frame(val type: Int, val flags: Int, val stream: Int, val payload: ByteArray) {
    fun has(flag: Int) = flags and flag != 0
  }

  private val input = DataInputStream(input)
  private val requestHeaders = requestHeaders(host)
  private var nextStream = 1
  private var greeted = false

  // What the resolver lets this connection still send. It gives more as it reads.
  private var window = DEFAULT_WINDOW

  override var lastUsed = 0L
  override var reusable = true
    private set

  override fun exchange(query: ByteArray, readMillis: Int): ByteArray {
    if (query.size !in Dns.HEADER_BYTES..minOf(MAX_MESSAGE.toLong(), window).toInt()) throw IOException("The query cannot be sent")
    readTimeout(readMillis)
    val stream = nextStream
    nextStream += 2
    window -= query.size
    // In one write, so that it leaves in as few packets as it can.
    output.write(request(stream, query))
    output.flush()
    val answer = answer(stream)
    if (answer.size < Dns.HEADER_BYTES || Dns.u16(answer, 0) != 0) throw IOException("Not the answer to the query")
    query.copyInto(answer, endIndex = ID_BYTES)
    return answer
  }

  override fun close() {
    try {
      closeable.close()
    } catch (ignored: IOException) {
    }
  }

  private fun request(stream: Int, query: ByteArray): ByteArray {
    val out = ByteArrayOutputStream()
    if (stream == 1) out.write(GREETING)
    out.write(frame(HEADERS, END_HEADERS, stream, requestHeaders))
    val message = query.copyOf().apply { fill(0, toIndex = ID_BYTES) }
    for (start in message.indices step MAX_FRAME) {
      val end = minOf(start + MAX_FRAME, message.size)
      out.write(frame(DATA, if (end == message.size) END_STREAM else 0, stream, message.copyOfRange(start, end)))
    }
    return out.toByteArray()
  }

  // Reads until the end of the answer, whatever else the resolver sends meanwhile.
  private fun answer(stream: Int): ByteArray {
    val body = ByteArrayOutputStream()
    var accepted = false
    var replies = 0

    // A resolver that asks for more and more, and reads none of it, would fill what the phone can send.
    fun reply(type: Int, payload: ByteArray = ByteArray(0)) {
      if (++replies > MAX_REPLIES) throw IOException("The resolver asks for too much")
      output.write(frame(type, ACK, 0, payload))
      output.flush()
    }

    while (true) {
      val frame = read()
      if (!greeted && (frame.type != SETTINGS || frame.has(ACK))) throw IOException("Not HTTP/2")
      greeted = true
      when (frame.type) {
        HEADERS -> {
          if (frame.stream != stream) throw IOException("Headers of another answer")
          val block = headerBlock(frame)
          // Those after the content say nothing that matters here.
          if (!accepted) ResponseHeaders.check(block)
          accepted = true
        }
        DATA -> {
          if (frame.stream != stream || !accepted) throw IOException("Content without its headers")
          body.write(content(frame))
          if (body.size() > MAX_MESSAGE) throw IOException("The answer is too long")
        }
        RST_STREAM -> if (frame.stream == stream) throw IOException("The resolver gave up on the query")
        SETTINGS -> if (!frame.has(ACK)) reply(SETTINGS)
        PING -> {
          if (frame.payload.size != PING_BYTES) throw IOException("Not a ping")
          if (!frame.has(ACK)) reply(PING, frame.payload)
        }
        GOAWAY -> {
          reusable = false
          if (number(frame.payload) < stream) throw IOException("The resolver closes the connection")
        }
        WINDOW_UPDATE -> if (frame.stream == 0) window += number(frame.payload)
        PUSH_PROMISE, CONTINUATION -> throw IOException("A frame out of place")
      }
      if (frame.type == DATA || frame.type == HEADERS) {
        if (frame.has(END_STREAM)) return body.toByteArray()
      }
    }
  }

  private fun headerBlock(first: Frame): ByteArray {
    var block = content(first)
    var last = first
    while (!last.has(END_HEADERS)) {
      last = read()
      if (last.type != CONTINUATION || last.stream != first.stream) throw IOException("The headers are cut short")
      block += last.payload
      if (block.size > MAX_HEADERS) throw IOException("The headers are too long")
    }
    return block
  }

  // A frame without its padding, and headers without their priority.
  private fun content(frame: Frame): ByteArray {
    val bytes = frame.payload
    val padded = frame.has(PADDED)
    val start = (if (padded) 1 else 0) + if (frame.type == HEADERS && frame.has(PRIORITY)) PRIORITY_BYTES else 0
    val end = bytes.size - if (padded && bytes.isNotEmpty()) bytes[0].toInt() and 0xff else 0
    if (start > end) throw IOException("A frame is cut short")
    return bytes.copyOfRange(start, end)
  }

  private fun read(): Frame {
    val header = ByteArray(FRAME_HEADER_BYTES).also(input::readFully)
    val length = (header[0].toInt() and 0xff shl 16) or Dns.u16(header, 1)
    if (length > MAX_FRAME) throw IOException("A frame is too long")
    return Frame(
      type = header[3].toInt() and 0xff,
      flags = header[4].toInt() and 0xff,
      stream = number(header, 5).toInt(),
      payload = ByteArray(length).also(input::readFully),
    )
  }

  // The 31 bits of a stream or of an increment. The bit above them is reserved.
  private fun number(bytes: ByteArray, offset: Int = 0): Long {
    if (bytes.size < offset + 4) throw IOException("A frame is cut short")
    return (Dns.u16(bytes, offset).toLong() shl 16 or Dns.u16(bytes, offset + 2).toLong()) and 0x7fff_ffff
  }

  companion object {
    // What TLS calls HTTP/2 (ALPN). Without it, the resolvers answer in HTTP/1.1.
    const val PROTOCOL = "h2"

    private const val PATH = "/dns-query"
    private const val ID_BYTES = 2
    private const val MAX_MESSAGE = 0xffff
    private const val MAX_FRAME = 16_384
    private const val MAX_HEADERS = 65_536
    private const val DEFAULT_WINDOW = 65_535L
    private const val FRAME_HEADER_BYTES = 9
    private const val PRIORITY_BYTES = 5
    private const val PING_BYTES = 8
    private const val MAX_REPLIES = 16

    private const val DATA = 0
    private const val HEADERS = 1
    private const val RST_STREAM = 3
    private const val SETTINGS = 4
    private const val PUSH_PROMISE = 5
    private const val PING = 6
    private const val GOAWAY = 7
    private const val WINDOW_UPDATE = 8
    private const val CONTINUATION = 9

    private const val ACK = 0x1
    private const val END_STREAM = 0x1
    private const val END_HEADERS = 0x4
    private const val PADDED = 0x8
    private const val PRIORITY = 0x20

    // No table of past headers (setting 1), which would link the answers to one another and need more
    // code to read, no answer that was not asked for (setting 2), and room for every answer of the
    // connection: each is at most a message long, which is what a stream has room for by itself.
    private val GREETING = "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n".toByteArray(Charsets.US_ASCII) +
      frame(SETTINGS, 0, 0, byteArrayOf(0, 1, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0)) +
      frame(WINDOW_UPDATE, 0, 0, byteArrayOf(0x7f, 0xff.toByte(), 0, 0))

    private fun frame(type: Int, flags: Int, stream: Int, payload: ByteArray = ByteArray(0)): ByteArray {
      val out = ByteArrayOutputStream(FRAME_HEADER_BYTES + payload.size)
      for (shift in listOf(16, 8, 0)) out.write(payload.size ushr shift)
      out.write(type)
      out.write(flags)
      for (shift in listOf(24, 16, 8, 0)) out.write(stream ushr shift)
      out.write(payload)
      return out.toByteArray()
    }

    // Each field by its place in the table of RFC 7541, appendix A: POST, https, then the path, the
    // name, the type sent and the type accepted, each with its value.
    private fun requestHeaders(host: String): ByteArray {
      val out = ByteArrayOutputStream()
      fun field(vararg name: Int, value: String) {
        name.forEach(out::write)
        out.write(value.length)
        out.write(value.toByteArray(Charsets.US_ASCII))
      }
      out.write(0x83)
      out.write(0x87)
      field(0x04, value = PATH)
      field(0x01, value = host)
      field(0x0f, 0x10, value = ResponseHeaders.DNS_MESSAGE)
      field(0x0f, 0x04, value = ResponseHeaders.DNS_MESSAGE)
      return out.toByteArray()
    }
  }
}

// The headers of an answer (HPACK, RFC 7541). Two fields count, the status and the type of the content,
// and one value is right for each, so the others are skipped unread, and the few values that count are
// compared as they come, compressed or not, without the code to decompress any.
internal object ResponseHeaders {
  const val DNS_MESSAGE = "application/dns-message"

  // Places in the table of RFC 7541, appendix A.
  private const val STATUS_200 = 8
  private val STATUSES = 8..14
  private const val CONTENT_ENCODING = 26
  private const val CONTENT_TYPE = 31
  private const val TABLE = 61

  // The names that count when they are spelled out rather than given by their place, then the values.
  // Each as it is, then compressed (RFC 7541, appendix B).
  private val NAMES = mapOf(
    STATUS_200 to listOf(":status".toByteArray(Charsets.US_ASCII), bytes(0xb8, 0x84, 0x8d, 0x36, 0xa3)),
    CONTENT_TYPE to listOf(
      "content-type".toByteArray(Charsets.US_ASCII),
      bytes(0x21, 0xea, 0x49, 0x6a, 0x4a, 0xc9, 0xf5, 0x59, 0x7f),
    ),
    CONTENT_ENCODING to listOf(
      "content-encoding".toByteArray(Charsets.US_ASCII),
      bytes(0x21, 0xea, 0x49, 0x6a, 0x4a, 0xc5, 0xa8, 0x87, 0x90, 0xd5, 0x4d),
    ),
  )
  private val OK = listOf("200".toByteArray(Charsets.US_ASCII), bytes(0x10, 0x01))
  private val TYPE = listOf(
    DNS_MESSAGE.toByteArray(Charsets.US_ASCII),
    bytes(0x1d, 0x75, 0xd0, 0x62, 0x0d, 0x26, 0x3d, 0x4c, 0x49, 0x52, 0x16, 0xa4, 0xa8, 0x40, 0xe6, 0x2f),
  )

  private fun bytes(vararg values: Int) = ByteArray(values.size) { values[it].toByte() }

  // Throws unless they say 200 and a DNS message, each once.
  fun check(block: ByteArray) {
    var statuses = 0
    var types = 0
    val reader = Reader(block)
    while (reader.more) {
      val first = reader.peek()
      if (first and 0x80 != 0) {
        when (val field = reader.number(7)) {
          STATUS_200 -> statuses++
          in STATUSES, !in 1..TABLE -> throw IOException("Not an answer")
          else -> if (field == CONTENT_TYPE) throw IOException("Not a DNS message")
        }
      } else if (first and 0xe0 == 0x20) {
        if (reader.number(5) != 0) throw IOException("A table that was refused")
      } else {
        val place = reader.number(if (first and 0x40 != 0) 6 else 4)
        val name = if (place == 0) placeOf(reader.text()) else place
        val value = reader.text()
        when (name) {
          in STATUSES -> if (value.isOneOf(OK)) statuses++ else throw IOException("Not an answer")
          CONTENT_TYPE -> if (value.isOneOf(TYPE)) types++ else throw IOException("Not a DNS message")
          CONTENT_ENCODING, !in 0..TABLE -> throw IOException("Not a plain answer")
        }
      }
    }
    if (statuses != 1 || types != 1) throw IOException("Not a DNS message")
  }

  private fun placeOf(name: Text): Int = NAMES.entries.firstOrNull { name.isOneOf(it.value) }?.key ?: 0

  private class Text(val compressed: Boolean, val bytes: ByteArray) {
    fun isOneOf(values: List<ByteArray>) = bytes.contentEquals(values[if (compressed) 1 else 0])
  }

  private class Reader(private val block: ByteArray) {
    private var at = 0
    val more get() = at < block.size

    fun peek() = block[at].toInt() and 0xff

    private fun next(): Int {
      if (!more) throw IOException("The headers are cut short")
      return peek().also { at++ }
    }

    // A number in the low `prefix` bits of a byte, and in the bytes that follow when it does not fit.
    fun number(prefix: Int): Int {
      val most = (1 shl prefix) - 1
      var value = next() and most
      if (value < most) return value
      for (shift in 0..14 step 7) {
        val byte = next()
        value += (byte and 0x7f) shl shift
        if (byte and 0x80 == 0) return value
      }
      throw IOException("A header is too long")
    }

    fun text(): Text {
      if (!more) throw IOException("The headers are cut short")
      val compressed = peek() and 0x80 != 0
      val length = number(7)
      if (length > block.size - at) throw IOException("The headers are cut short")
      at += length
      return Text(compressed, block.copyOfRange(at - length, at))
    }
  }
}
