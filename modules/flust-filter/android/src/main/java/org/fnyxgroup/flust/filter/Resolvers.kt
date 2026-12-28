package org.fnyxgroup.flust.filter

import java.net.InetAddress

// The resolvers, in the order the filter prefers them, each over DNS over TLS first and reached by its
// fixed addresses, so that flust never looks up their names, which strict mode blocks for every
// app. Each certificate must be valid for the resolver's name. Addresses and names checked against
// each operator's documentation on 2026-11-28. See docs/decisions/0051-resolver-chain-dns-sb.md.
object Resolvers {
  const val PORT = 853
  const val HTTPS_PORT = 443

  private val IPV4 = Regex("^(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])(\\.(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])){3}$")
  private val IPV6 = Regex("^[0-9a-f]*(:[0-9a-f]*){2,7}$")

  // IPv4 first in each: an IPv6-only network still reaches it through the phone's 464XLAT, and an
  // IPv4 failure there is immediate.
  val QUAD9 = endpoint("dns.quad9.net", "9.9.9.9", "149.112.112.112", "2620:fe::fe", "2620:fe::9")

  // DNS.SB comes before Cloudflare where Quad9 does not answer, as in France: it says it logs no
  // query and sends no part of the client's address upstream. It blocks no malware.
  val DNSSB = endpoint("dot.sb", "185.222.222.222", "45.11.45.11", "2a09::", "2a11::")

  // Cloudflare's malware-blocking resolver, the last fallback.
  val CLOUDFLARE = endpoint(
    "security.cloudflare-dns.com",
    "1.1.1.2",
    "1.0.0.2",
    "2606:4700:4700::1112",
    "2606:4700:4700::1002",
  )

  // Each resolver with the name the app shows for it (RESOLVERS in src/features/filter/filter-bridge.ts),
  // so that the names cannot fall out of the chain's order.
  private val NAMED = listOf(QUAD9 to "Quad9", DNSSB to "DNS.SB", CLOUDFLARE to "Cloudflare")

  val CHAIN = NAMED.map { it.first }

  // The same resolvers in the same order, for a network that blocks port 853, at the same addresses, so
  // with the same blocking. DNS.SB documents another of its names for HTTPS. Checked against each
  // operator's documentation on 2026-12-28. See docs/decisions/0069-filter-through-https.md.
  val HTTPS_CHAIN = listOf(overHttps(QUAD9), overHttps(DNSSB, "doh.sb"), overHttps(CLOUDFLARE))

  // The names of the two chains, one after the other, as ResolverChain.active counts them.
  val NAMES = NAMED.map { it.second }.let { names -> names + names.map { "$it (HTTPS)" } }

  private fun overHttps(resolver: ResolverEndpoint, host: String = resolver.host) =
    ResolverEndpoint(host, HTTPS_PORT, resolver.addresses, https = true)

  private fun endpoint(host: String, vararg addresses: String) =
    ResolverEndpoint(host, PORT, addresses.map(::literal))

  // getByName parses a literal address and looks up anything else: only IPv4 dotted digits and
  // IPv6 with colons reach it, never a name.
  internal fun literal(address: String): InetAddress {
    require(IPV4.matches(address) || IPV6.matches(address)) { "Not an IP literal: $address" }
    return InetAddress.getByName(address)
  }
}
