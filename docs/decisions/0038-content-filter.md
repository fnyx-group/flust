# 0038 Content filter

## Context

V0.2 adds a filter that blocks pornography and AI-generated pornography across the whole phone ([Content filter](../product/content-filter.md)). flust has no server and promises that no one sees the browsing ([0001](0001-local-first.md), [0006](0006-no-network-access.md)). Android and iOS offer different tools: Android lets an app run a local VPN, iOS offers Screen Time with individual authorization and caps custom domains.

## Decision

- Android: a local `VpnService` that carries DNS only, in the Kotlin module `modules/flust-filter`.
  - The tunnel routes a fake DNS address and the addresses of the major public resolvers, in IPv4 and IPv6. Other traffic never enters it.
  - DNS on port 53, over UDP and TCP, is answered. Other TCP to a routed address is reset at once, other UDP is dropped, so encrypted DNS to a known resolver fails fast and browsers fall back to the system resolver.
  - Each name and its parents are looked up in compiled lists ([0039](0039-filter-lists-and-licenses.md)). A blocked name gets NXDOMAIN. An allowed name goes over DNS over TLS, or over DNS over HTTPS where that is blocked ([0069](0069-filter-through-https.md)), to Quad9, or to DNS.SB then Cloudflare when Quad9 does not answer ([0033](0033-android-filter-network-access.md), [0051](0051-resolver-chain-dns-sb.md)).
  - The decision follows a fixed order: the strict mode guard, SafeSearch, the user's exceptions, the blocked categories, then the resolver. The strict guard comes first so a user exception cannot reopen a bypass.
  - SafeSearch rewrites Google, Bing, DuckDuckGo and YouTube to their restricted names with a CNAME, resolved by the filter. More names came later, for [Brave Search and Ecosia](#update-2026-12-25-safesearch-on-brave-search-and-ecosia) and for [DuckDuckGo](#update-2026-12-25-more-duckduckgo-names).
  - The settings live in their own file in `noBackupFilesDir`, encrypted with AES-GCM under their own Android Keystore key, so the service can start at boot without the database.
  - Each change of the settings sets up a new tunnel before the old one closes, with the other of two fake DNS addresses. Android then empties the Java address caches of apps, not its resolver's cache, which the new tunnel does not reset since it updates the same network. SafeSearch answers carry a TTL of a minute at most, so turning a protection on applies within a minute.
  - The lists and the system certificates are read off the main thread, the lists once per run of the service and the certificates once per process, before the new tunnel is set up: a running tunnel keeps filtering meanwhile, and a tunnel is never up without its lists. A start that a stop, a revoked consent or newer settings made stale is dropped (`TunnelStarts.kt`). The settings are decrypted once per process and kept in memory with the stop reason, so the status the app reads every two seconds decrypts nothing on the JavaScript thread.
  - The service starts again after a reboot when it was on and the VPN consent still holds, and the app resumes it at launch, unless another VPN is up ([0047](0047-filter-foreground-service.md#update-2026-12-28-another-vpn-is-left-alone)). That includes a filter disconnected in Android's VPN settings: the next launch turns it back on without asking, since a disconnect there would otherwise bypass the wait for turning it off ([0040](0040-filter-delay.md)). While flust keeps running, it shows that the filter was turned off in Android's settings, with a button to turn it back on.
- iOS: Screen Time with Apple's automatic adult filter and at most 45 of our domains. flust sends nothing. The adult filter is Apple's, and works under Apple's own terms. The architecture, the identifiers and the choice of the domains are in [0057](0057-ios-content-filter.md).
- The app offers two controls only: Filter, and Strict YouTube on Android. While the filter is on, adult sites, AI porn (nudify, deepfakes, sexual AI chat), strict mode and SafeSearch on Google, Bing, DuckDuckGo and YouTube (moderate, strict with the switch) are fixed, with the engines of the [updates below](#update-2026-12-25-safesearch-on-brave-search-and-ecosia). Each extra switch would be a way to weaken the filter in a weak moment. The engine keeps its categories and their settings internally; the bridge to the app passes Strict YouTube alone.
- The AI companions category, off by default in lot 1, is removed with its list and its strings. Its general companion apps become exceptions under the rule that keeps Reddit and X open, since their main purpose is not sexual; AI chat built for sex stays blocked.
- Anything that weakens the filter waits 20 minutes on the continuous clock, then asks once more ([0040](0040-filter-delay.md)), on both platforms. Anything that strengthens it is immediate.
- DNS offers no restricted mode for X, TikTok, Reddit or Instagram. Blocking a whole network is a possible later feature, not part of V0.2.
- In V0.2, lot 1, the engine ran behind a development setting, in the development build only. From lot 2, every Android build ships it ([0041](0041-filter-network-permissions.md)), and only the measure of the lists and the log of why the tunnel stopped stay development tools. That log, `FilterLog.kt`, writes the stop reason and the exception's class, never a message, a name or an address, and a manifest meta-data that only the development variant sets to true turns it on.

## Consequences

- On Android the filter covers every app that uses the system DNS, and flust can see and explain each bypass: strict Private DNS, another VPN, the VPN turned off.
- Lookups pass through flust's code, which must stay small and audited. A crash of the service stops the filter, and flust shows it.
- iOS coverage depends on Apple's filter and on 45 domains, so the two platforms do not block the same things. The website says what each allows.
- Full tunnels, accessibility services, Device Owner and DNS proxy extensions are left aside, for the reasons in the design.
- Someone who wants only some categories, or exceptions, cannot have them in V0.2. That is the price of a filter that cannot be weakened one switch at a time.

## Update, 2026-12-25: SafeSearch on Brave Search and Ecosia

SafeSearch also rewrites two names, as each engine documents for networks:

- `search.brave.com` to `forcesafe.search.brave.com`. Brave asks to override that name alone, not the names under it, such as `cdn.search.brave.com` and `imgs.search.brave.com`. The target redirects to `safe.search.brave.com`, which locks safe search on strict.
- `www.ecosia.org` to `strict-safe-search.ecosia.org`. Ecosia documents `www` alone. The bare `ecosia.org` and `m.ecosia.org` only redirect to it, so they are not rewritten.

Both targets answer for the original name with a valid certificate.

`noai.search.brave.com`, a second search site of Brave, does not lock safe search, and the restricted server has no certificate for it. flust blocks that name whenever the filter is on, with or without strict mode, as part of SafeSearch and not of the bypass list. `search.brave.com` stays usable.

The order of the decision does not change. The SafeSearch step blocks that one name or rewrites the others, before the user's exceptions, so an exception for one of these names neither lifts its restriction nor reopens the blocked one.

Yandex, Yahoo, Qwant, Startpage and the other search engines are not restricted: the [known limits](../product/content-filter.md#known-limits) say what is known of each. They stay open, since blocking them would stop every search on them.

## Update, 2026-12-25: more DuckDuckGo names

SafeSearch rewrote `duckduckgo.com`, `www` and `start` only, so other names under `duckduckgo.com` that serve the same search got around it. It now rewrites eleven of them to `safe.duckduckgo.com` too: `noai`, `html`, `lite`, `beta`, `next`, `ac`, `i`, `r`, `news`, `tor` and `store`.

DuckDuckGo documents the rewrite for `duckduckgo.com` alone. Its certificate covers every name under that one, and on 2026-12-25 the restricted server answered for each of the eleven:

- For `noai`, `beta` and `next`, the page of a search carries the strict setting, which it does not without the rewrite.
- For `ac`, `i`, `r`, `news`, `tor` and `store`, the page of a search carries the strict setting even when its address asks to turn safe search off (`kp=-2`). The suggestions of `ac` and the site icons of `i` still load.
- For `html` and `lite`, the search form loads. Their results were not seen, since DuckDuckGo asked for proof that a person was searching, so a phone has to confirm that they are strict.

`safe-noai.duckduckgo.com` is strict by itself. `ddg.gg`, `duck.com` and the other short names only redirect to `duckduckgo.com`, so none of these is rewritten. `links`, `icons`, `external-content` and `proxy` are not either.

These names were found by trying likely ones, so others may serve the search too, which the [known limits](../product/content-filter.md#known-limits) say.

## Update, 2026-12-28: more names of Google, Bing and the secure DNS providers

- SafeSearch also rewrites `ipv4.google.com` and `ipv6.google.com`, and `www2`, `www4` and `edgeservices` under `bing.com`. Microsoft documents the last one, for the sidebar of Edge. On 2026-12-28 the restricted servers answered for each of them with a valid certificate. `cn`, `m`, `global`, `www1` and `www3` under `bing.com`, and `images.google.com`, only redirect to the main site.
- The bypass list gains 39 names. It had the names that browsers use for Cloudflare and NextDNS, but not `cloudflare-dns.com` and `dns.nextdns.io`, which their guides give, nor any of AdGuard DNS. Most come from their provider's own pages or code, read the same day. The three of DNSPod and the former names of AdGuard were not found there: DNSPod's answered as secure DNS servers, and AdGuard's three lead to the addresses of its current servers. Each serves DNS, and no site or app that we know needs one for anything else. `dns0.eu` was left out, since the service has closed.
- The [known limits](../product/content-filter.md#known-limits) said that secure DNS set by hand never goes around the filter. It does with a provider that is not on the list.
- Startpage's restricted name is still not used: its help page refused to be read, so nothing from Startpage itself says what to rewrite.
