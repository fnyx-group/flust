# 0069 DNS over HTTPS where port 853 is blocked

Extends [0051](0051-resolver-chain-dns-sb.md) and [0033](0033-android-filter-network-access.md).

## Context

The Android filter sends allowed lookups over DNS over TLS, on port 853. Some networks block that port: the filter then had no DNS, no site opened, and flust said that no resolver answers. The way out for the person was to turn the filter off, after 20 minutes, or to leave the network. The three resolvers also answer over DNS over HTTPS (RFC 8484), on port 443, which a network cannot block without blocking the web.

Checked against the three services on 2026-12-28, from France:

- Quad9 answers HTTP/1.1 with the status 505: it needs HTTP/2. DNS.SB and Cloudflare accept both.
- All three speak HTTP/2 only to a client that asks for it in the TLS handshake (ALPN).
- Quad9 refuses lookups from France over HTTPS as over TLS, with `REFUSED`.
- The pages of the three operators state no difference between the two ways, in what is blocked or in what is logged. Quad9 counts lookups by protocol, and Cloudflare's logs have a field for it. None says what it does with the headers of a request, so flust sends none that it can leave out.

## Decision

- DNS over TLS stays first. The filter goes through HTTPS only once each of the three resolvers has failed over DNS over TLS on the network in use, for a lookup or for a probe. The lookup that finds it goes on over HTTPS by itself.
- The services, their order and their addresses do not change: `dns.quad9.net`, `doh.sb` and `security.cloudflare-dns.com`, on port 443, with the path `/dns-query`. DNS.SB documents `doh.sb` for HTTPS and `dot.sb` for TLS, at the same addresses. flust looks up none of these names. There is still no plain DNS and no resolver of the system.
- The probes of DNS over TLS go on meanwhile: at once when HTTPS first answers, then after 30 seconds, 2 and 10 minutes, then every hour. As soon as one passes, the lookups go back to DNS over TLS, and what was found over HTTPS is forgotten. A change of network starts with DNS over TLS again. When Android says that the network works again, DNS over TLS is tried beside the lookups, which stay on HTTPS until it answers.
- TLS is checked as before: version 1.2 or 1.3, the authorities that ship with Android only, and the name of the resolver ([0033](0033-android-filter-network-access.md)). A server that does not agree on HTTP/2 gets no request.
- A request is a `POST` with the method, the scheme, the name and path of the resolver, and the type `application/dns-message`, sent and accepted. There is no User-Agent, no cookie, no language and no length. The ID of the DNS message is 0, as RFC 8484 advises, and the app gets its own back. The message is not padded, as over DNS over TLS.
- Only the status 200 with the type `application/dns-message` is accepted. A redirect fails, like any other status, and its address is not read. An answer has at most 65,535 bytes, a frame 16,384 and the headers 65,536.
- A lookup sent and its whole answer have 3 seconds, and 5 for a probe. The TLS handshake has 2, and 5 for a probe. This holds over DNS over TLS too, where each read had that time to itself, so an answer sent one byte at a time could hold a worker with no end, as could a resolver that reads nothing, since a write has no timeout. A clock of its own, one thread for all the connections, closes the socket when the time is up (`TimeLimit`). The four workers of the tunnel also answer the blocked names, so none may stay held. Closing a connection has one second, since it sends a last message.
- For each lookup, flust answers at most 16 frames that ask for a reply, `SETTINGS` and `PING`, then leaves the connection.
- The HTTP/2 client is flust's own, `DohConnection.kt`, about 330 lines of Kotlin with no socket in it. It sends one request at a time, turns off the header table and server push, and refuses any frame that has no place there. The two headers that count are compared with the few values that are right, compressed or not, and so are their names when an answer spells them out. It therefore holds no code to decompress the others. `ResolverTransport.kt` still opens every socket, and `Resolvers.kt` still builds every endpoint, which the source scan checks.
- On Android 7 to 9, nothing changes: an app can ask for HTTP/2 in the TLS handshake from Android 10 only. A network that blocks port 853 leaves the filter without DNS there, and flust says so.
- The state without an answer ([0051](0051-resolver-chain-dns-sb.md#update-2026-12-28-when-no-resolver-answers)) shows once the three resolvers have failed both ways.

### Rejected

- HTTP/1.1, which needs less code. Quad9, the first resolver, does not accept it.
- OkHttp (Apache-2.0), already in the app through React Native. It can take the sockets, the addresses and the TLS settings that flust gives it, and its redirects and retries can be turned off. That makes a second way to manage connections beside the one of the filter, more code for the audit to cover, and headers of its own to remove, such as its User-Agent, for one request on a connection that the filter already has.
- HTTPS first, or both at once. DNS over TLS is less code on the path of nearly every phone, and tells the resolver less.
- Remembering the networks that block port 853, to spare the wait there. flust would store something about the places the phone goes to.

## Consequences

- Measured on a computer with the real resolvers, and with port 853 that drops everything: the first lookup takes 3.6 seconds, 3 of them on DNS over TLS, and the next ones about 35 ms. Where the port refuses at once, there is no such wait. With no app asking, the way through HTTPS is found by the probes, in 6 to 12 seconds or so.
- Nothing goes over HTTPS while one resolver answers over DNS over TLS, so most networks see no change.
- A very slow link is the exception. With a round trip above one second, no connection opens in the time that a lookup gives it, whatever the port, so the lookup tries HTTPS in vain too. In a simulation with a round trip of 1.1 seconds, a site asked for first got its address after 8.3 seconds instead of 5.5, the retries of the app included, and after 9.5 instead of 6.5 when no app had asked for anything for 25 seconds. With 1.6 or 2.4 seconds, nothing changed. The probes have more time, and the lookups that follow use the connection they opened.
- On a network that drops everything both ways, the first lookup fails after 6 seconds instead of 3, and the next ones at once. flust says that no resolver answers after about 15 seconds when an app asks for names, and 24 when none does. It can take 44 if every connection opens and then says nothing.
- An app that asks for names all the time on such a network causes about 370 tries in an hour over DNS over TLS, as before, and as many over HTTPS. A phone left alone has only the planned probes, 3 in the first hour each way. No alarm and no wake lock is used.
- The probes still have 9 threads at most. They were enough for three networks in a row that say nothing, and are now for one and a half: after two such networks in less than 25 seconds, the probes of the next one can wait for those of the first to end. Lookups do not wait for probes, and try the resolvers themselves.
- The network sees a connection to port 443 of a known resolver, with its name in the TLS handshake. A network that blocks these addresses or these names leaves the filter without DNS, as before.
- The resolvers get the same lookups from the same address as over DNS over TLS.
- The names and the addresses of the resolvers stay blocked for every other app, over HTTPS too ([0038](0038-content-filter.md)).
- The notice shown before the VPN consent names the three services and says that the lookups go encrypted, not by which protocol. It stays exact, and does not change. The declaration for Google Play names both protocols.
- `DohConnection.kt` joins the scope of the audit.
