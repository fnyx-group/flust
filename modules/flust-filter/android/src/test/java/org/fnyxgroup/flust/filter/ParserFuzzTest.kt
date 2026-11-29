package org.fnyxgroup.flust.filter

import org.junit.Test
import kotlin.random.Random

// Random input for the code that reads what apps send into the tunnel: valid packets and queries
// cut short, with a length field made inconsistent or bytes overwritten, and plain random bytes.
// None of it may throw. FilterEngine drops a packet whose handling throws, but a parser has to
// refuse bad input by returning null, not by failing halfway. The seeds are fixed, so a failure
// reproduces; its message gives the seed, the iteration and the input.
class ParserFuzzTest {
  private class Field(val offset: Int, val width: Int)

  private class Sample(val bytes: ByteArray, val fields: List<Field>)

  @Test
  fun packetsRefuseAnyInputWithoutThrowing() {
    val samples = packetSamples()
    fuzz { random ->
      val bytes = mutate(random, samples.random(random))
      // The tunnel is read into a buffer that may be larger than the packet, its rest left from before.
      val rest = if (random.nextBoolean()) 0 else random.nextInt(1, 64)
      val buffer = bytes + ByteArray(rest) { random.nextInt().toByte() }
      val length = if (random.nextInt(4) == 0) random.nextInt(0, buffer.size + 1) else bytes.size
      buffer.copyOf(length) to {
        Packets.parse(buffer, length)?.let { packet ->
          Packets.udp(packet)
          Packets.tcp(packet)
        }
      }
    }
  }

  @Test
  fun dnsQueriesRefuseAnyInputWithoutThrowing() {
    val samples = querySamples()
    fuzz { random ->
      val bytes = mutate(random, samples.random(random))
      bytes to {
        // What QueryProcessor does with the result, short of the lists and the resolver.
        val query = Dns.parseQuery(bytes)
        if (query != null) {
          Dns.fitForUdp(Dns.answer(query, Dns.NOERROR), query)
        } else if (Dns.isQueryHeader(bytes)) {
          Dns.error(bytes, Dns.FORMERR)
        }
      }
    }
  }

  @Test
  fun tcpResponderHandlesAnySegmentsWithoutThrowing() {
    for (seed in SEEDS) {
      val random = Random(seed)
      var clock = 0L
      val pending = mutableListOf<(ByteArray?) -> Unit>()
      val expected = HashMap<Int, Long>()
      val responder = TcpDnsResponder(
        send = { bytes ->
          val segment = checkNotNull(Packets.parse(bytes, bytes.size)?.let(Packets::tcp)) { "sent an unreadable packet" }
          expected[segment.destinationPort] = segment.acknowledgment
        },
        resolve = { _, reply ->
          // PacketHandler answers SERVFAIL at once, from inside this call, when its queue is full.
          if (random.nextInt(8) == 0) reply(answer(random)) else pending += reply
        },
        initialSequence = { random.nextLong(0, 1L shl 32) },
        now = { clock },
      )
      repeat(STEPS) { step ->
        var input = ByteArray(0)
        try {
          when (random.nextInt(20)) {
            in 0..13 -> {
              input = clientSegment(random, expected)
              val packet = Packets.parse(input, input.size)
              val segment = packet?.let(Packets::tcp)
              if (packet != null && segment != null) responder.handle(packet, segment)
            }
            in 14..17 -> if (pending.isNotEmpty()) pending.removeAt(random.nextInt(pending.size))(answer(random))
            else -> {
              clock += random.nextLong(0, 40_000)
              responder.expire()
            }
          }
        } catch (error: Throwable) {
          throw AssertionError("seed $seed, step $step, last segment ${input.toHex()}", error)
        }
      }
    }
  }

  private fun fuzz(case: (Random) -> Pair<ByteArray, () -> Unit>) {
    for (seed in SEEDS) {
      val random = Random(seed)
      repeat(ITERATIONS) { iteration ->
        val (input, run) = case(random)
        try {
          run()
        } catch (error: Throwable) {
          throw AssertionError("seed $seed, iteration $iteration, input ${input.toHex()}", error)
        }
      }
    }
  }

  // One change, or two, to a valid message.
  private fun mutate(random: Random, sample: Sample): ByteArray {
    var bytes = sample.bytes.copyOf()
    repeat(if (random.nextInt(4) == 0) 2 else 1) {
      bytes = when (random.nextInt(5)) {
        0 -> bytes.copyOf(random.nextInt(0, bytes.size + 1))
        1 -> setField(random, bytes, sample.fields.random(random))
        2 -> overwrite(random, bytes)
        3 -> bytes + randomBytes(random, 1, 64)
        else -> randomBytes(random, 0, 128)
      }
    }
    return bytes
  }

  private fun overwrite(random: Random, bytes: ByteArray): ByteArray {
    if (bytes.isEmpty()) return bytes
    repeat(random.nextInt(1, 5)) { bytes[random.nextInt(bytes.size)] = random.nextInt().toByte() }
    return bytes
  }

  // A length or count set to a value at the edges of the message, or anywhere.
  private fun setField(random: Random, bytes: ByteArray, field: Field): ByteArray {
    if (field.offset + field.width > bytes.size) return bytes
    val edges = listOf(0, 1, bytes.size - 1, bytes.size, bytes.size + 1, 0xffff, random.nextInt(0, 0x10000))
    val value = edges.random(random)
    if (field.width == 2) {
      bytes[field.offset] = (value shr 8).toByte()
      bytes[field.offset + 1] = value.toByte()
    } else {
      bytes[field.offset] = value.toByte()
    }
    return bytes
  }

  private fun packetSamples(): List<Sample> {
    val query = TestData.query("example.com", udpPayloadSize = 1232)
    val framed = byteArrayOf(0, query.size.toByte()) + query
    val samples = mutableListOf<Sample>()
    for (version in listOf(4, 6)) {
      val (client, dns) = if (version == 4) TestData.CLIENT_V4 to TestData.DNS_V4 else TestData.CLIENT_V6 to TestData.DNS_V6
      val header = if (version == 4) 20 else 40
      val ip = if (version == 4) listOf(Field(0, 1), Field(2, 2), Field(6, 2)) else listOf(Field(4, 2))
      samples += Sample(Packets.buildUdp(version, client, dns, 40000, 53, query), ip + Field(header + 4, 2))
      for (flags in listOf(Packets.TCP_SYN, Packets.TCP_ACK or Packets.TCP_PSH, Packets.TCP_FIN or Packets.TCP_ACK)) {
        val payload = if (flags and Packets.TCP_PSH != 0) framed else ByteArray(0)
        samples += Sample(Packets.buildTcp(version, client, dns, 40000, 53, 5000, 1001, flags, payload), ip + Field(header + 12, 1))
      }
      val options = List(8) { Field(header + 20 + it, 1) }
      val syn = withMaxSegmentSize(Packets.buildTcp(version, client, dns, 40000, 53, 5000, 0, Packets.TCP_SYN), header)
      samples += Sample(syn, ip + Field(header + 12, 1) + options)
    }
    return samples
  }

  // A SYN with the maximum segment size option, which only this parser reads among the options.
  private fun withMaxSegmentSize(packet: ByteArray, header: Int): ByteArray {
    val options = byteArrayOf(1, 2, 4, 0x05, 0xb4.toByte(), 0, 0, 0)
    val bytes = packet.copyOfRange(0, header + 20) + options
    bytes[header + 12] = (((20 + options.size) / 4) shl 4).toByte()
    if (bytes[0].toInt() shr 4 == 4) {
      bytes[2] = (bytes.size shr 8).toByte()
      bytes[3] = bytes.size.toByte()
    } else {
      bytes[5] = (20 + options.size).toByte()
    }
    return bytes
  }

  private fun querySamples(): List<Sample> {
    val counts = listOf(Field(2, 2), Field(4, 2), Field(6, 2), Field(8, 2), Field(10, 2), Field(12, 1))
    val longest = List(4) { "a".repeat(61) }.joinToString(".")
    val queries = listOf(
      TestData.query("example.com"),
      TestData.query("www.example.org", type = Dns.TYPE_AAAA, udpPayloadSize = 4096),
      TestData.query("${"x".repeat(63)}.example.net", udpPayloadSize = 1232),
      TestData.query(longest),
      withCompressedOpt(TestData.query("example.com", udpPayloadSize = 1232)),
    )
    return queries.map { query -> Sample(query, counts + Field(query.size - 9, 2) + Field(query.size - 2, 2)) }
  }

  // The OPT record's name as a pointer to the question, which the EDNS reader follows.
  private fun withCompressedOpt(query: ByteArray): ByteArray {
    val optStart = query.size - 11
    return query.copyOf(optStart) + byteArrayOf(0xc0.toByte(), 12) + query.copyOfRange(optStart + 1, query.size)
  }

  private fun clientSegment(random: Random, expected: Map<Int, Long>): ByteArray {
    val port = 40000 + random.nextInt(4)
    val version = if (port % 2 == 0) 4 else 6
    val (client, dns) = if (version == 4) TestData.CLIENT_V4 to TestData.DNS_V4 else TestData.CLIENT_V6 to TestData.DNS_V6
    val flags = FLAGS.random(random)
    val sequence = expected[port]?.takeIf { random.nextInt(4) != 0 } ?: random.nextLong(0, 1L shl 32)
    val acknowledgment = random.nextLong(0, 1L shl 32)
    val payload = when (random.nextInt(4)) {
      0 -> ByteArray(0)
      1 -> frame(TestData.query("example.com"))
      2 -> frame(TestData.query("example.org")).let { it.copyOf(random.nextInt(0, it.size + 1)) }
      else -> randomBytes(random, 0, 600)
    }
    val destination = if (random.nextInt(10) == 0) 443 else 53
    val bytes = Packets.buildTcp(version, client, dns, port, destination, sequence, acknowledgment, flags, payload)
    if (random.nextInt(5) == 0) bytes[random.nextInt(bytes.size)] = random.nextInt().toByte()
    return bytes
  }

  // A DNS over TCP frame, its length sometimes wrong.
  private fun frame(message: ByteArray): ByteArray {
    val length = if (message.size % 3 == 0) message.size + 7 else message.size
    return byteArrayOf((length shr 8).toByte(), length.toByte()) + message
  }

  private fun answer(random: Random): ByteArray? = if (random.nextInt(4) == 0) null else randomBytes(random, 0, 3000)

  private fun randomBytes(random: Random, from: Int, until: Int) = ByteArray(random.nextInt(from, until)) { random.nextInt().toByte() }

  private fun ByteArray.toHex() = joinToString("") { "%02x".format(it) }

  companion object {
    private val SEEDS = listOf(1L, 2L, 3L, 4L)
    private const val ITERATIONS = 25_000
    private const val STEPS = 20_000
    private val FLAGS = listOf(
      Packets.TCP_SYN,
      Packets.TCP_SYN or Packets.TCP_ACK,
      Packets.TCP_ACK,
      Packets.TCP_ACK or Packets.TCP_PSH,
      Packets.TCP_FIN or Packets.TCP_ACK,
      Packets.TCP_FIN,
      Packets.TCP_RST,
      Packets.TCP_RST or Packets.TCP_ACK,
      Packets.TCP_SYN or Packets.TCP_FIN,
      0,
    )
  }
}
