# 0051 DNS.SB in the resolver chain

Supersedes [0045](0045-resolver-chain.md).

## Context

The Android filter forwards allowed lookups to Quad9, then Cloudflare, then DNS4EU ([0045](0045-resolver-chain.md)). Quad9 stopped serving users located in France on 24 November 2026, so there the lookups go to the fallbacks. Outside France, Quad9 still answers everything.

DNS4EU keeps query logs with a pseudonym of the address for up to six months, shares them with its project partners, and applies court-ordered blocks to all its resolvers. Cloudflare keeps truncated addresses for up to 25 hours and aggregates without limit.

## Decision

- The filter forwards to an ordered chain of three resolvers, each over DNS over TLS on port 853, at hard-coded addresses, with the certificate checked for its name against the certificates that ship with Android only, TLS 1.2 and later:
  1. Quad9, `dns.quad9.net`: 9.9.9.9, 149.112.112.112, 2620:fe::fe, 2620:fe::9.
  2. DNS.SB, `dot.sb`: 185.222.222.222, 45.11.45.11, 2a09::, 2a11::.
  3. Cloudflare's malware-blocking resolver, `security.cloudflare-dns.com`: 1.1.1.2, 1.0.0.2, 2606:4700:4700::1112, 2606:4700:4700::1002.

  The addresses and names were checked against each operator's documentation on 2026-11-28. All their addresses are already among the public resolvers that the tunnel routes ([0038](0038-content-filter.md)), and their names are in the strict mode list, which a test checks.

- DNS4EU leaves the chain. Its addresses stay routed into the tunnel and its name stays in the strict mode list, like those of the other public resolvers.
- Quad9 stays first wherever it answers: it does not log client addresses and blocks malware.
- DNS.SB comes second, for privacy where Quad9 does not answer, as in France. It is run by xTom GmbH in Germany, under the GDPR, and says it logs no query and sends no part of the client's address upstream. Its FAQ says it blocks or filters no domain, except for legal requirements. DNS4EU's court-ordered blocks are therefore not what sets the two apart, since DNS.SB may have to apply such orders too: DNS4EU leaves for its query logs, kept up to six months with a pseudonym of the address and shared with its project partners.
- DNS.SB's terms of service, read on 2026-11-28, allow free use for personal and non-commercial use only (section 3), and require prior authorization for commercial use, such as using DNS.SB as an upstream resolver for commercial products or services, or integrating it into software or hardware sold to customers (section 4). Its FAQ asks applications that need high query volumes to contact it first. flust's use is non-commercial: the app is free, has no ads, is open source and is run by a non-profit association. Each phone queries DNS.SB from its own address for its own lookups. The association asks xTom for written confirmation of this use before the release, and the release checklist checks it ([Release](../development/release.md)).
- Cloudflare comes last, as the fallback when neither of the two others answers.
- Everything else of the chain stays as [0045](0045-resolver-chain.md) set it: the short query budgets, the failover on errors and `REFUSED`, the background probes and their waits, the reset on network changes, the kept connections, the restart after a crash ([0049](0049-filter-restart-after-crash.md)), and no fallback to plain DNS or to the system's resolver.

## Consequences

- In France, the allowed lookups go to DNS.SB, and to Cloudflare when DNS.SB fails too. Elsewhere they still go to Quad9.
- The malware protection depends on the resolver in use. Quad9 and Cloudflare block malware domains, DNS.SB does not, so in France the filter's own lists are the only blocking while DNS.SB answers. The app states it.
- Three operators can see the allowed lookups, with the phone's IP address. What each publishes, read on 2026-11-28:
  - Quad9 does not log client IP addresses.
  - DNS.SB logs no query and sends no client address upstream.
  - Cloudflare deletes its resolver logs and the truncated addresses within 25 hours, and keeps aggregates without limit ([Content filter](../product/content-filter.md#resolver)).
- DNS.SB reserves the right to block IP addresses or whole networks, for abuse or legal reasons. A phone on such a network fails over to Cloudflare.
- The disclosure before the VPN consent names the three in order, says what each keeps and that DNS.SB blocks no malware.
- Strict mode still blocks `dns.sb`, `dot.sb`, `doh.sb` and `doq.sb`, which DNS.SB's certificate also names, for every app. flust's own lookups go by address and are not affected.

## Update, 2026-12-28: when no resolver answers

On a network that blocks port 853, or on a Wi-Fi that waits for a sign-in, no resolver answers and no site opens, while flust said that the filter protects the phone. After an outage on the same network, DNS stayed down for 20 to 28 seconds more, since the chain was tried again at most every 30 seconds. The waits also counted on the date of the phone: set back a day during an outage, it kept DNS down until the next planned probe, up to an hour. Both were measured on a simulation of the chain, not on a phone.

What changes:

- The waits of the chain, the age of the kept connections and that of the TCP exchanges count on `SystemClock.elapsedRealtime`, which the date does not move and which runs while the phone sleeps.
- When every resolver has failed, the whole chain is probed again when an app asks for a name, or when flust reads the state of the filter to show it. At most every 3 seconds during the first minute of an outage, then every 10 seconds. The planned probes, after 30 seconds, 2 and 10 minutes, then every hour, stay as they were.
- The network callback also tells when a network that was already there works again: Android could reach the internet through it (`NET_CAPABILITY_VALIDATED`), as after the sign-in page of a Wi-Fi, or it is no longer on hold (`NET_CAPABILITY_NOT_SUSPENDED`), as when a mobile signal is back. If no resolver had passed a probe, every one is probed at once, beside the probes that still wait for the silence before (`NetworkTracker`, `ResolverChain.networkWorks`).
- The chain says that it gets no answer once every resolver has failed a probe, and until one passes. The app shows it as a state of its own, or as a phone without a network. The mobile network that Android keeps in the background beside a Wi-Fi does not count: apps cannot use it, and Android does not tell them when it goes, so flust believed that a phone in airplane mode had one ([Content filter](../product/content-filter.md#no-answer-from-the-resolvers)).
- A tunnel that ends by itself asks for the restart job 3 seconds later, or a minute later when it already did within the last minute. It waited for the periodic job, up to 15 minutes. When another VPN is what ended it, Android says so just after, and the job is cancelled.

What it costs: a try goes to the three resolvers, each over its addresses in turn, for 12 seconds at most when nothing answers. On a network that stays silent, an app that asks for names all the time causes about 370 tries in an hour. When no app asks for anything, as on a phone left alone, there are only the planned probes, 3 in the first hour, as before. No alarm and no wake lock is used, so nothing here wakes a phone that sleeps.

In the simulation, with an app that asks every second, DNS comes back within 4 seconds after an outage of up to 50 seconds, and within 11 seconds after a longer one that Android did not report. When Android reports that the network works again, the probes start at once.

The resolvers, their order, the budgets of the lookups and the absence of any fallback to plain DNS do not change. A network that blocks port 853 for good still leaves the filter without DNS. DNS over HTTPS on port 443 is the way out there, decided the same day in [0069](0069-filter-through-https.md), which also changes the times and the number of tries given here.

## Update, 2027-01-02: DNS.SB agrees in writing

The association wrote to DNS.SB on 25 November 2026, then on 18 December, to ask whether flust may use it as its default resolver. DNS.SB's administrator answered on 2 January 2027: "Feel free to use our service." flust uses it less than what was asked, only where Quad9 does not answer. The whole exchange is kept with the association's records, as the release checklist asks ([Release](../development/release.md)).
