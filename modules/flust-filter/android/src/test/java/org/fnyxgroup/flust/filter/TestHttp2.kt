package org.fnyxgroup.flust.filter

import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.InputStream

// What a resolver reads and writes over HTTP/2, to build what DohConnection reads and check what it
// sends.
object TestHttp2 {
  const val DATA = 0
  const val HEADERS = 1
  const val RST_STREAM = 3
  const val SETTINGS = 4
  const val PUSH_PROMISE = 5
  const val PING = 6
  const val GOAWAY = 7
  const val WINDOW_UPDATE = 8
  const val CONTINUATION = 9

  const val END_STREAM = 0x1
  const val ACK = 0x1
  const val END_HEADERS = 0x4

  val PREFACE = "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n".toByteArray(Charsets.US_ASCII)
  private const val DNS_MESSAGE = "application/dns-message"

  class Frame(val type: Int, val flags: Int, val stream: Int, val payload: ByteArray)

  // :status 200 and the type of a DNS message, each as Quad9, DNS.SB and Cloudflare send it, compressed.
  val OK = bytes(0x20, 0x88, 0x0f, 0x10, 0x90) + hex("1d75d0620d263d4c495216a4a840e62f")

  fun bytes(vararg values: Int) = ByteArray(values.size) { values[it].toByte() }

  fun hex(text: String) = text.chunked(2).map { it.toInt(16).toByte() }.toByteArray()

  // A field whose name is in the table of RFC 7541, neither compressed nor kept.
  fun field(index: Int, value: String) =
    (if (index < 15) bytes(index) else bytes(0x0f, index - 15)) + bytes(value.length) + value.toByteArray(Charsets.US_ASCII)

  fun headers(status: String = "200", type: String? = DNS_MESSAGE) =
    field(8, status) + (type?.let { field(31, it) } ?: ByteArray(0))

  fun frame(type: Int, flags: Int = 0, stream: Int = 0, payload: ByteArray = ByteArray(0)): ByteArray {
    val out = ByteArrayOutputStream()
    for (shift in listOf(16, 8, 0)) out.write(payload.size shr shift)
    out.write(type)
    out.write(flags)
    for (shift in listOf(24, 16, 8, 0)) out.write(stream shr shift)
    out.write(payload)
    return out.toByteArray()
  }

  fun answer(message: ByteArray, stream: Int = 1, headers: ByteArray = OK) =
    frame(HEADERS, END_HEADERS, stream, headers) + frame(DATA, END_STREAM, stream, message)

  // Null at the end of the connection.
  fun read(input: InputStream): Frame? {
    val first = input.read()
    if (first < 0) return null
    val data = DataInputStream(input)
    val length = first shl 16 or data.readUnsignedShort()
    val type = data.readUnsignedByte()
    val flags = data.readUnsignedByte()
    val stream = data.readInt()
    return Frame(type, flags, stream, ByteArray(length).also(data::readFully))
  }

  fun readAll(bytes: ByteArray): List<Frame> = bytes.inputStream().let { input -> generateSequence { read(input) }.toList() }
}
