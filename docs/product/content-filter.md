# Content filter

flust 0.2 adds a filter that blocks pornography and AI-generated pornography in the browsers and apps that [each platform lets it cover](#what-people-get). On Android, another profile of the phone, such as a work profile, is not filtered. It is built only from what Android and iOS provide. There is no server of ours, no subscription, and flust always says when the filter is not protecting.

This document records the design for both platforms. Android comes first, then the iPhone. The decisions are [0038](../decisions/0038-content-filter.md) for the filter on both platforms, [0057](../decisions/0057-ios-content-filter.md) for the iPhone, [0039](../decisions/0039-filter-lists-and-licenses.md) for the lists, [0033](../decisions/0033-android-filter-network-access.md) and [0041](../decisions/0041-filter-network-permissions.md) for the network access of the Android filter, [0040](../decisions/0040-filter-delay.md) for the delay, and [0042](../decisions/0042-filter-onboarding-and-disclosure.md) for the onboarding step and the disclosure.

## Principles

1. flust never sees the browsing on iPhone, and keeps nothing of it on Android. flust runs no remote filtering service, and no query is logged, and no reference to a queried name is kept after its answer ([0033](../decisions/0033-android-filter-network-access.md)). On iPhone, flust sends nothing. The adult filter is Apple's, and works under Apple's own terms.
2. Anything that weakens the filter waits 20 minutes on the continuous clock ([0024](../decisions/0024-lock-wait.md)). Anything that strengthens it is immediate.
3. The filter stops the impulse, not a determined adult. A second phone or a factory reset will always get through, and flust says so.
4. Lists under permissive licenses only. Android applies them all, the iPhone at most 45 names.
5. One maintainer can keep it running. Network code stays small, lives in one module and is audited before release.
6. flust tells the truth. The app shows when the filter is inactive and why, and the website says what each platform allows.

## What people get

| Feature                                         | Android                                         | iPhone                                                                               |
| ----------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| Controls in the app                             | Filter, Strict YouTube                          | Filter                                                                               |
| Safari private browsing                         | Unchanged                                       | Disabled while the filter is on                                                      |
| Adult sites                                     | Our lists, about 304,000 domains                | Apple's automatic adult filter                                                       |
| AI porn: nudify, deepfakes, sexual AI chat      | Our AI list                                     | Our 45 priority domains                                                              |
| SafeSearch on the [engines listed](#safesearch) | Forced through DNS                              | Not available                                                                        |
| Browsers covered                                | Every app that uses the system DNS              | Every app that uses WebKit, to be checked one by one                                 |
| Turning the filter off in flust                 | Waits 20 minutes                                | Waits 20 minutes                                                                     |
| Erasing everything                              | The filter stays on                             | The filter is turned off, with no wait                                               |
| One-step bypass                                 | Strict Private DNS, another VPN                 | Removing the Screen Time authorization with Face ID                                  |
| Bypass detected                                 | At once, the app shows filter inactive          | When flust is opened again                                                           |
| Blocking the removal of flust                   | Not possible without Device Owner               | An option for every app, off at first, which Apple does not guarantee                |
| What leaves the phone                           | Allowed DNS lookups, encrypted, to the resolver | flust sends nothing. The adult filter is Apple's, and works under Apple's own terms. |

## Controls

The filter has two switches and nothing more: Filter, and Strict YouTube on Android. On the iPhone, its screen also has [the one that keeps apps from being deleted](#kept-apps), which changes nothing of the filter. While the filter is on, everything else is fixed: adult sites, AI porn (nudify, deepfakes, sexual AI chat), strict mode against bypasses, and SafeSearch on Google, Bing, DuckDuckGo, Brave Search, Ecosia and YouTube, moderate on YouTube and strict with the switch. Each extra switch would be a way to weaken the filter in a weak moment. The engine keeps its categories internally, for its tests and a later version.

Turning either switch on is immediate. Turning either off starts a 20-minute wait on the continuous clock, shown as a countdown that can be cancelled at any time. When it ends, flust asks for one last confirmation, and the request expires if it is not confirmed within 10 minutes. The wait survives a restart of the app, a change of the date and time, and a reboot, which never credits the time the phone was off ([0040](../decisions/0040-filter-delay.md)). On iPhone, a date moved forward past the end of the request can end it at the next start of flust, and the filter then stays on. The request is the same on every screen that shows it, so a cancel holds for all of them. A request shows only once it is saved, and stays until it is applied: when it cannot be saved, or the filter cannot be turned off, the screen says so. It adds that the filter stays on only while it reads as on. It also says when Strict YouTube could not be turned on. A failure that comes once that screen was closed or covered shows once, on the next screen in front that can say it ([0057](../decisions/0057-ios-content-filter.md#update-2026-12-24-a-request-that-takes-long)).

DNS has no equivalent of Strict YouTube for X, TikTok, Reddit or Instagram: none of them offers a restricted name to rewrite to. Blocking a whole network is a possible later feature, not part of V0.2.

## In the app

- Settings has a Filter row with its state: on, off or inactive. It opens the filter screen: the state at the top, with the reason and what to do when inactive, or the time left of a request while it waits, then the two switches, one line on what the filter blocks, the 20 minutes that turning it off takes, a row "Learn more" that opens over SafeSearch, the other profiles, Chrome's secure DNS and the resolvers asked, and links to the always-on VPN setting, with its state and, until it is on, a line saying to tap flust's gear, and to the licenses of the lists. While the filter is on and Android would pause flust when it is not opened for months, a row opens that setting, with one line on why ([0049](../decisions/0049-filter-restart-after-crash.md)).
- The onboarding presents the filter in a step of its own before the start point, with the disclosure in full, "Accepter et activer" and "Plus tard" ([0042](../decisions/0042-filter-onboarding-and-disclosure.md)).
- Turning the filter on from the filter screen shows the same disclosure in a sheet whenever Android's VPN dialog will follow.
- Home shows a filter that protects with a violet tag, a shield and "Filtre actif", at the end of the header row, by the same rules as the filter screen, and an inactive filter with one on the caution surface, "Filtre inactif". A filter that no resolver answers has "Filtre sans réponse", on the same surface. It shows nothing while the filter is off or being checked, or while the phone has no network. The tag takes no height, so home keeps its fit at 667 points, and it opens the filter screen.
- About has a Licenses row with the license texts of the list sources and of the app's libraries ([0043](../decisions/0043-third-party-licenses.md)).
- The iPhone has the same row, screen, chip and step. Its screen has one switch for the filter, the one that [keeps apps from being deleted](#kept-apps) under it, and says what the filter does, that flust sends nothing, what is not covered, and that the filter can be removed in Settings with no wait. The notice about private browsing shows in a sheet before each turning on, and in full in the onboarding step. Strict YouTube, SafeSearch, the resolvers, Chrome's secure DNS, the always-on VPN and the pause of unused apps are Android's alone. The Licenses screen lists the libraries of the iPhone app and the sources of the 45 names its filter adds, aegis today, since it ships none of the other lists.
- `filter-offer.ts` in `src/features/filter` holds what each platform's filter says, and the state of the Android filter decides its own controls.

### Inactive states

| State                     | How flust knows                                                                 | What flust says and offers                                                                  |
| ------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Strict Private DNS        | A network with a Private DNS hostname, read with `ACCESS_NETWORK_STATE`         | Choose Automatic in the network settings, with a button that opens them                     |
| Another VPN               | The tunnel is down, and flust's own connections go through a VPN                | Another VPN took over. Turn the filter back on, which disconnects the other VPN             |
| Consent lost              | Android's VPN consent no longer holds, read without asking for the VPN          | Turn the filter back on, after the disclosure                                               |
| VPN turned off by Android | The system revoked the tunnel, and no other VPN is up. Shown while flust runs   | Turned off in Android or by another VPN. Turn it back on. The next launch does it by itself |
| Lists unreadable          | The compiled lists failed to load                                               | Update flust. No button                                                                     |
| Start refused at boot     | Android refused to start the service after a reboot. Not shown as an error      | The filter resumes when flust opens, and always-on avoids the wait                          |
| Stopped                   | Any other stop, such as an error in the tunnel or the app stopped by the system | Turn the filter back on                                                                     |
| Settings unreadable       | The filter's settings cannot be read, or are lost, and no tunnel runs           | flust can't read them. Turn the filter on, with Strict YouTube                              |

### No answer from the resolvers

When no resolver answers, allowed names do not resolve, so sites do not open. The tunnel runs and blocks as before, but flust does not say that it protects. It shows a state of its own, which clears by itself:

| State      | How flust knows                                                                                                         | What flust says and offers                                                                                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No answer  | Every resolver failed its last probe, over TLS and over HTTPS, and none passed one since, on a phone that has a network | The filter gets no answer, and sites do not open for now. Sign in to the Wi-Fi if it asks for it, or try another network. flust keeps trying. A button opens the network settings. Home shows it too |
| No network | The same, on a phone that Android says has no network                                                                   | No network, and that the filter picks up again once the connection is back. Nothing on home, since the phone says it itself                                                                          |

A lookup that fails on every resolver is not enough to show it: the probes that start at once have to fail too, over DNS over TLS then over HTTPS. On a network that drops everything in silence, that takes about 15 seconds when an app asks for names, and 24 when none does ([0069](../decisions/0069-filter-through-https.md)). The filter switch stays on, and a request to turn the filter off works as usual. The decision is in [0051](../decisions/0051-resolver-chain-dns-sb.md#update-2026-12-28-when-no-resolver-answers).

With unreadable settings, flust does not know whether the filter was left on, and never says that it is off. Both switches show off, and only Filter can be used. Home shows the chip, since nothing protects, even to someone who had turned the filter off. A pending request stays. When a tunnel runs, its own settings are what flust shows. Most of these errors pass, and the filter then follows its settings again. Some never do. A filter turned on meanwhile is then not saved, so it has to be turned on again after flust is killed or the phone restarts, unless always-on starts it. It can still be turned off after the wait, but Strict YouTube cannot be turned off alone ([0047](../decisions/0047-filter-foreground-service.md#update-2026-12-25-settings-that-cannot-be-read)).

flust reads these when a screen comes into focus and when the app returns to the foreground, and every two seconds on the filter screen.

A filter that is on and stopped comes back by itself when flust launches, whatever stopped it, as long as Android's VPN consent holds and no other VPN is up. That includes a disconnect in Android's VPN settings: turning it off there would otherwise be the easiest way around the 20 minute wait. The state above only shows while flust keeps running after the disconnect, until the periodic job brings the filter back, within about 15 minutes.

Another VPN that is up is left alone, at launch as at boot and by the jobs. flust then says that another VPN took over, and a tap on "Réactiver le filtre" takes the place back, without a dialog when the consent still holds. Once the other VPN is disconnected, the filter comes back with the next launch or the periodic job ([0047](../decisions/0047-filter-foreground-service.md#update-2026-12-28-another-vpn-is-left-alone)).

### Chrome's secure DNS

With secure DNS set to a provider of the bypass list, Chrome does not fall back to the system resolver: strict mode blocks the provider's name and the tunnel resets its address, so browsing in Chrome stops. The filter screen says to set secure DNS back to Automatic in Chrome's settings. A provider that is not on the list goes around the filter ([known limits](#known-limits)).

### Block connections without VPN

Android has this switch under always-on. It refuses every connection that does not go through the VPN, and flust's VPN carries lookups alone, so nothing loads on the phone. The filter screen says to leave it off, under the line about always-on. When it is on, which the running service reads with `VpnService.isLockdownEnabled()` from Android 10, flust does not say that it protects: the state reads "Android coupe Internet sur ce téléphone.", with the switch to turn off and a button to the VPN settings, and home shows "Filtre à régler". On Android 7 to 9, flust cannot see it.

## Android

A local VpnService that carries DNS only. It is the only way to apply our own lists to every app that uses the system DNS without a server. The code is in `modules/flust-filter`.

### How it works

1. The VPN announces a fake DNS address, in IPv4 and IPv6, and routes only that address and the addresses of the major public resolvers into the tunnel. All other traffic never goes through flust. The resolver addresses are those of Chromium's list of DNS over HTTPS providers.
2. Each name is looked up in the compiled lists, then its parents (`video.example.com`, then `example.com`), in the categories that are switched on.
3. A blocked name gets NXDOMAIN.
4. An allowed name is sent over DNS over TLS to the resolver, or over DNS over HTTPS on a network that blocks it ([0069](../decisions/0069-filter-through-https.md)), with sockets marked by `protect()` so they leave the tunnel.
5. Queries arrive over UDP and over TCP. An answer too large for UDP is cut with the truncation flag, and the app asks again over TCP.
6. The service never touches the database or its key, and logs no query. It keeps no cache, and no reference to a queried name is kept after its answer: the system's own DNS cache does the rest. Its settings are encrypted under a key of their own. When the filter is started and they cannot be read, it runs with Strict YouTube, so that it is never weaker than what was chosen.
7. Each change of the settings from the app sets up a new tunnel, then closes the one it replaces, so lookups never leave the filter in between. The two tunnels use different fake DNS addresses, so Android empties the Java address caches of apps. Its resolver keeps its cache, so every answer flust rewrites for SafeSearch carries a TTL of a minute at most, and a stronger SafeSearch setting applies within a minute.
8. DNS on port 53 to a fake address or to a routed resolver address is answered by flust. Other TCP connections to these addresses are reset at once and other UDP is dropped, so encrypted DNS to a known resolver fails fast and apps fall back to the system resolver. This does not depend on strict mode. A resolver missing from the list stays reachable.

The VPN service runs in the foreground, so that manufacturers that kill apps swiped away from recents leave it running. While notifications are allowed, Android shows a silent notification for it, hidden on the lock screen, whose words do not say what flust is for. flust never asks for the notification permission for it, and turning its channel off keeps the protection. After a kill, a job restarts the filter a few seconds after flust leaves recents, and another checks every 15 minutes ([0047](../decisions/0047-filter-foreground-service.md)).

Android's automatic Private DNS tries DNS over TLS to the VPN's DNS address first. The tunnel resets that connection at once, so Android falls back to plain DNS through the filter without waiting.

### Resolver

The filter forwards allowed lookups to a chain of three resolvers, in this order ([0051](../decisions/0051-resolver-chain-dns-sb.md)). Quad9 and Cloudflare block known malware domains, DNS.SB does not, so the malware protection depends on the resolver in use, which the app states. Family resolvers can be offered later as options.

| Resolver                          | Name                          |
| --------------------------------- | ----------------------------- |
| Quad9, a nonprofit in Switzerland | `dns.quad9.net`               |
| DNS.SB, run by xTom in Germany    | `dot.sb`                      |
| Cloudflare, malware blocking      | `security.cloudflare-dns.com` |

What each operator publishes about the lookups it receives, read on 2026-11-28:

- Quad9 does not log client IP addresses.
- DNS.SB, run by xTom GmbH in Germany, under the GDPR. It logs no query, sends no part of the client's IP address upstream and blocks or filters no domain, except for legal requirements. It reserves the right to block IP addresses or whole networks for abuse or legal reasons.
- Cloudflare, under the 1.1.1.1 policy, which covers its malware-blocking resolver. The client's IP address is not written to disk, except in network packets sampled from at most 0.05% of the traffic, for troubleshooting and attack mitigation, with no stated retention. The resolver logs keep the name, the type, the answer code, the network's AS number and country, and the address truncated to its first three IPv4 bytes or first 48 IPv6 bits, and are deleted within 25 hours, except a sample without addresses used for aggregates. The aggregates, among them the list of every name asked with its count and the time it was first asked in each region, are kept without limit. APNIC can query the anonymised logs, names, types and resolver locations but no client address, for non-profit research.

Quad9 stopped serving people located in France on 24 November 2026: their lookups go to DNS.SB, and to Cloudflare when DNS.SB fails too. DNS.SB comes before Cloudflare because it logs no query, where Cloudflare keeps truncated addresses up to 25 hours and aggregates without limit. A lookup gets 1 second to connect, 2 seconds for the TLS handshake and 3 seconds for the answer, with every resolver, and moves on to the next resolver when one of them runs out, on any other error, and on a `REFUSED` answer. `SERVFAIL`, `NXDOMAIN` and every other answer go back to the app, but a `SERVFAIL` also has the resolver probed in the background. A probe asks for the root's name servers and passes only when it gets them. The filter probes the chain in the background when the tunnel starts and on each change of network, which makes every resolver not probed yet. A resolver that fails a lookup is probed again at once, then after 30 seconds, 2 minutes and 10 minutes, then every hour, and takes its place again as soon as a probe passes. When none answers, they are also tried again when a network that was there works again, and when an app asks for a name, at most every 3 seconds for a minute, then every 10 seconds ([0051](../decisions/0051-resolver-chain-dns-sb.md#update-2026-12-28-when-no-resolver-answers)). A lookup goes to the first resolver that passed, then to those not probed yet, and never to one known to fail. When every resolver fails, the lookup gets `SERVFAIL`.

The module reaches each resolver over DNS over TLS, on port 853, or over DNS over HTTPS, on port 443, by its hard-coded IPv4 and IPv6 addresses. It never looks up their names, which strict mode blocks for every app along with the other DoH and DoT providers, and its sockets leave the tunnel through `protect()`, so the route that sends other apps' traffic to these addresses into the tunnel does not apply to them. TLS still validates each certificate for the resolver's name, against the certificates that ship with Android only: a certificate authority added by the person or a device policy is not trusted. Tests check that strict mode blocks the resolvers' names and their subdomains through the real filter rules, that each resolver is reached by its fixed addresses on these ports, that these addresses are routed into the tunnel, and that the names shown in the app follow the chain's order. That the resolvers actually answer is checked on a device ([Manual checklist](../development/manual-checklist.md)).

Some networks block port 853. Once the three resolvers have failed over DNS over TLS on the network in use, the filter reaches the same three in the same order over DNS over HTTPS, on port 443, at the same addresses. Where the port drops everything in silence, the first lookup takes about 4 seconds, and the next ones do not wait. DNS over TLS is still probed, and takes the lookups back as soon as it answers, or on another network. The names used are `dns.quad9.net`, `doh.sb` and `security.cloudflare-dns.com`. The operators state no difference between the two ways in what they block or log. A request holds only what HTTP/2 and RFC 8484 ask for: no User-Agent, no cookie, no language. Android 7 to 9 cannot do it. The filter never falls back to plain DNS: when both ways fail, flust says that [no resolver answers](#no-answer-from-the-resolvers). The decision is in [0069](../decisions/0069-filter-through-https.md).

The TLS and HTTP/2 code of the module is part of the audit scope ([0033](../decisions/0033-android-filter-network-access.md)).

### Strict mode

On by default. It blocks the bypass category: the names of DoH and DoT providers, of VPN and proxy providers, and the Firefox canary domain. Its guard wins over user exceptions, so a user exception for a resolver name cannot reopen a bypass. Routing the public resolvers' addresses into the tunnel does not depend on it (step 8 of [How it works](#how-it-works)).

| Bypass                                    | What flust does                                                                                                                                                    | What stays open                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Browser DoH in Chrome, Edge, Brave, Opera | Blocks the bootstrap names of DoH providers. In automatic mode, Chromium only upgrades to DoH when the system resolver is on its list, and our fake address is not | DoH to a hand-typed IP address                        |
| Firefox DoH on by default                 | NXDOMAIN for the canary domain `use-application-dns.net`                                                                                                           | DoH turned on by hand, covered by the bootstrap names |
| Browser with a built-in VPN, proxy or Tor | Blocks VPN and proxy provider names from the bypass category                                                                                                       | Tor bridges and unknown proxies                       |

### SafeSearch

flust rewrites search engine names with a CNAME to their restricted version and resolves the target itself.

| Engine                                                                                          | Target                                                                         |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Google, with Google's official per-country domain list, `ipv4.google.com` and `ipv6.google.com` | `forcesafesearch.google.com`                                                   |
| Bing, the names below                                                                           | `strict.bing.com`                                                              |
| DuckDuckGo, the names below                                                                     | `safe.duckduckgo.com`                                                          |
| Brave Search, `search.brave.com` alone                                                          | `forcesafe.search.brave.com`                                                   |
| Ecosia, `www.ecosia.org` alone                                                                  | `strict-safe-search.ecosia.org`                                                |
| YouTube                                                                                         | `restrictmoderate.youtube.com` by default, `restrict.youtube.com` as an option |

Bing documents the rewrite for `www.bing.com`, and for `edgeservices.bing.com`, the search of the Edge sidebar. flust also applies it to `bing.com`, `www2.bing.com` and `www4.bing.com`, which serve the same search. Google's `ipv4` and `ipv6` names are not in its list of domains, and serve its search too. The restricted servers answer for each of these names, as checked on 2026-12-28: the page of an image search on Bing then has no SafeSearch setting left, and the page of the sidebar says that it is strict. What Google shows on `ipv4` and `ipv6` is still to be seen on a phone.

DuckDuckGo documents the rewrite for `duckduckgo.com`. flust also applies it to names under `duckduckgo.com` that serve the same search: `www`, `start`, `noai`, `html`, `lite`, `beta`, `next`, `ac`, `i`, `r`, `news`, `tor` and `store`. The restricted server answers for each of them, and still gives the suggestions of `ac` and the site icons of `i`. There may be others: see the [known limits](#known-limits). With the rewrite, `html` and `lite` open the usual home page, and their light pages stay at `/html/` and `/lite/`.

Brave Search's target redirects to `safe.search.brave.com`, where safe search is locked on strict. Brave asks not to override the names under `search.brave.com`, such as `cdn.search.brave.com` and `imgs.search.brave.com`. One of them, `noai.search.brave.com`, is a search site of its own that cannot be restricted, so flust blocks it. Ecosia documents `www.ecosia.org` alone, and the bare `ecosia.org` only redirects to it.

SafeSearch comes right after the guard of strict mode and before the user exceptions, so an exception for one of these names neither lifts its restriction nor reopens the blocked one. It does not depend on strict mode.

### Known limits

flust detects and shows these, with the reason and what to do.

1. Private DNS in strict mode sends lookups around the VPN. flust detects it and explains how to switch to Automatic. Refusing port 853 would break all resolution instead of filtering. Detecting it needs `ACCESS_NETWORK_STATE`, which the production build requests from lot 2 ([0041](../decisions/0041-filter-network-permissions.md)).
2. Another VPN app takes over, since Android runs one VPN at a time. flust leaves it alone, and says so.
3. The VPN is turned off in the settings, or the app is force stopped. flust restarts the tunnel and guides people to the always-on VPN setting, which only they can enable. A force stop also cancels the restart jobs, so the filter comes back when flust opens, or at once with always-on.
4. Clear data in the Android settings resets the lock and the delay.
5. flust can be uninstalled. Nothing prevents it without Device Owner.

These are not detected.

1. flust sees another VPN only once it is connected. Bringing the filter back, at boot, after an update, from a job or at launch, can therefore take the place of a VPN that is connecting or reconnecting in that very instant. A VPN that starts with the phone can lose its first attempt that way, except when it had the place before the reboot: flust then waits 30 seconds ([0047](../decisions/0047-filter-foreground-service.md#update-2026-12-28-another-vpn-is-left-alone)). flust does not see a VPN that leaves flust out either, and takes its place.
2. An allowed name that is a CNAME to a blocked name still resolves, since flust matches the name asked, not the names in the resolver's answer.
3. A browser's own DNS cache, about a minute in Chrome, and connections already open, such as the YouTube app's, keep their answers after Strict YouTube is turned on.
4. Android's resolver keeps its cache when the settings change. A new tunnel updates the same network, with new DNS addresses, and in Android's code (`DnsResolver`, `resolv_set_nameservers`) new DNS servers replace the old ones without emptying the cache: only a network that goes away, or an explicit flush that apps cannot ask for, empties it. On the API 37 emulator, a cached `www.youtube.com` kept its moderate answer for more than 20 minutes after Strict YouTube was turned on, with the resolver's TTL of about half an hour, and its strict answer after it was turned off. SafeSearch answers are therefore capped at a minute. A name that a change of settings newly blocks, such as a removed exception, still resolves until its cached answer expires, up to the resolver's TTL.
5. Secure DNS set by hand in a browser. With one of the providers of the bypass list, browsing in Chrome stops rather than going around the filter, and the filter screen explains how to set it back. With a provider that is not on the list, or one typed as an IP address that the tunnel does not route, the lookups go around the filter. The list holds the providers of Chromium and Firefox and those we found documented by the largest others, and can never hold them all. `dns0.eu` is not in it: the service has closed, and its name no longer resolves.
6. SafeSearch is not forced on Yandex, Yahoo, Qwant, Startpage or any other search engine outside the [SafeSearch](#safesearch) table, and they stay open, as decided on 2026-12-25: blocking them would stop every search on them. Their image search can show what SafeSearch would hide. The adult sites of the lists stay blocked. As read on 2026-12-28, Yandex documents one IP address, `213.180.193.56`, to put in the hosts file for `yandex.ru`, and no name to rewrite to: flust could answer with that address, but only for `yandex.ru`, and does not. Yahoo's help gives a setting for each person, and nothing for networks. Startpage's support announced a restricted name, `safe.startpage.com`, which flust does not use: its help page could not be read on 2026-12-28, so what it covers is not checked. Qwant's help could not be read either, so whether it offers one is not known. `yandex.by` is blocked, by one of the lists.
7. `noai.search.brave.com`, which Brave opened in December 2026 for searches without AI answers, does not load while the filter is on. It leaves safe search to the person's setting, and the restricted server has no certificate for that name, so a rewrite would show an error. flust blocks it instead, and `search.brave.com` stays usable.
8. Other names of DuckDuckGo may serve its search without SafeSearch. It publishes no list of them that we found, and the names that flust rewrites were found by trying likely ones.
9. A second profile on the phone is not filtered: a work profile, Secure Folder on Samsung, the private space of Android 15, or another user. Android gives each profile its own VPN, so flust would have to be installed and turned on there too. The onboarding step says it in one line, and the filter screen behind "Learn more".
10. The names that only the local network knows, such as `livebox.home` or `fritz.box`, do not resolve while the filter is on: allowed names go to a public resolver, which does not know them. The address of the device, such as `192.168.1.1`, still works. Sending such names to the DNS of the network would let that network answer for part of the lookups, and is not decided.

### Containment

These rules from [0033](../decisions/0033-android-filter-network-access.md) and [0030](../decisions/0030-production-android-permissions.md) apply.

1. Network code lives only in the filter's Kotlin module. The source scan allows network APIs there alone, each file only for its part. The lint rules, which read the TypeScript, stay as they are.
2. The filter opens sockets only to the resolver, from one file, and tests check it.
3. From lot 2, `INTERNET` and `ACCESS_NETWORK_STATE` are in the allowlist of `scripts/check-android-release.sh`, for the filter only. Every other blocked permission stays blocked. The release check fails on a build without the filter's VPN service, without one of these two permissions, or with any other VPN service ([0041](../decisions/0041-filter-network-permissions.md)).
4. An independent security audit of the filter takes place before the public release.

### Rejected

| Option                              | Why                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| Full tunnel                         | Much more network code, lower throughput                                                |
| Private DNS to a filtering resolver | A third party sees every lookup, it is turned off in two steps, no delay, not our lists |
| Accessibility service               | Reads the whole screen, strict Play policy, removed by Android's advanced protection    |
| Device Owner                        | Requires a factory reset                                                                |

## iPhone

Screen Time with individual authorization, available since iOS 16. There is no VPN. flust sends nothing. The adult filter is Apple's, and works under Apple's own terms. The decision is [0057](../decisions/0057-ios-content-filter.md).

### How it works

1. flust asks for the Screen Time authorization, confirmed with Face ID or the passcode. When the answer takes more than a second, flust says that it is waiting for it ([0057](../decisions/0057-ios-content-filter.md#update-2026-12-24-a-request-that-takes-long)).
2. flust turns on Apple's automatic adult filter and adds our domains. This disables private browsing in Safari, which the activation screen says before the person turns the filter on.
3. Our domains are capped at 45 in code, with a test. Apple documents a limit of 50, and a developer saw Screen Time stop blocking without any error above 49. The rule of [0057](../decisions/0057-ios-content-filter.md#choosing-the-45-domains) chooses them among the AI list, from `lists/ios/candidates.txt`, and the build step writes them into `modules/flust-filter/ios/FilterDomains.swift`, compiled into the iPhone app alone. Of the 53 candidates of 19 December 2026, none tested yet on an iPhone, the 8 left out are the last names of group 5, whose names do not say what the sites do.
4. The filter itself does not block the removal of flust. Apple's setting covers every app, and individual authorization does not guarantee it. It is [an option apart](#kept-apps).
5. Turning the filter off in flust waits 20 minutes, as on Android. iOS gives no boot count, so the wait counts only the time that has certainly passed on the phone's elapsed clock, and moving the date never shortens it ([0040](../decisions/0040-filter-delay.md#update-2026-12-22-the-wait-on-ios-without-the-date)).
6. At each launch, and each time it comes back, flust reads whether the authorization is still granted and whether the store holds the filter. It says so otherwise, after four readings over three seconds: that the filter is inactive when the access is denied or the store holds nothing, and that it cannot confirm the filter when the authorization reads as neither approved nor denied, as Apple documents for each launch. While one of these shows, flust reads again every 5 seconds. It never asks for the authorization by itself.
7. A filter that the store holds and that the database says nothing of, as after a restore, counts as wanted, and turning it off takes the 20 minutes. If the access reads as denied, it counts only once the access is back, and shows as off until then. A filter turned off after the wait counts again only if the store still holds it and the access reads as approved.
8. Erasing everything turns the filter off. If only that fails, flust opens as new, says that the filter may still be on and how to remove it.

The Swift of `modules/flust-filter` makes the calls to Apple ([0057](../decisions/0057-ios-content-filter.md#update-2026-12-22-the-screen-time-module)), and the screens decide when ([0057](../decisions/0057-ios-content-filter.md#update-2026-12-22-the-screens)). None of it has run on an iPhone yet.

| State                    | How flust knows                                                                                                                                   | What flust says and offers                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| No access to Screen Time | The authorization reads as denied                                                                                                                 | The filter is not protecting, and flust no longer has access. Turn the filter back on, after the notice                   |
| Not confirmed            | The authorization reads as neither approved nor denied                                                                                            | flust can't confirm that the filter is protecting, and whether its setting is still there. Check access, after the notice |
| Not confirmed as off     | Turned off after the wait, and the authorization reads as neither approved nor denied while the store still holds the filter, or was just cleared | flust can't confirm that the filter is off. Check access, which never turns it on                                         |
| Off, may come back       | Turned off after the wait, the authorization reads as denied and the store still holds the filter                                                 | The filter is off, and can come back if flust is given access again                                                       |
| Removed                  | The access is approved, the store holds nothing, and the filter should be on                                                                      | The filter is not protecting, it is no longer in Screen Time. Turn the filter back on, after the notice                   |
| Not known                | Screen Time does not answer, or the database cannot be read                                                                                       | flust can't tell whether the filter is on. Try again                                                                      |

The wording for people is: "flust turns on Apple's adult filter and adds up to 45 sites. While it is on, you can't use private browsing in Safari." The filter screen adds, behind "Learn more", that it can be removed in Settings, with no wait.

### Blocked apps

Next to the filter, the person can block apps, whole categories and sites that they choose in Apple's picker ([0071](../decisions/0071-block-apps-on-iphone.md)). flust knows how many, never which ones. What is chosen is blocked at once. What is taken out stays blocked for 20 minutes, then until it is confirmed. The filter and the blocked apps share the access to Screen Time and nothing else: turning one off leaves the other as it is. Erasing everything removes both.

### Kept apps

On the filter screen, a switch keeps apps from being deleted ([0077](../decisions/0077-keep-apps-on-iphone.md)). It is off at first. Apple's setting covers every app of the iPhone, flust included, and has nothing for one app alone. Turning it on is immediate. Turning it off waits 20 minutes, then asks once more, as for the filter, with a request of its own: both can wait on the same screen, this one in its own row. It shares the access to Screen Time with the filter and the blocked apps, and nothing else. flust says that it is off only once it has read it, says when it could not be turned off, and lets the person try again at once: what was confirmed never takes another wait, and never comes back on by itself. Erasing everything turns it off at once. Removing flust's access in Settings takes no wait, and whether apps can then be deleted is to be checked. None of it has run on an iPhone yet. On Android it does not exist, since Google Play forbids it.

### Known limits

1. An adult can remove the authorization in the Settings with Face ID, without any delay. flust cannot see it before it is opened again. The filter screen says this in advance.
2. No forced SafeSearch, since there is no DNS to rewrite. What Apple's filter blocks in image results is measured during testing.
3. The coverage of Apple's automatic filter is unknown, AI sites included. It is measured on our test set.
4. Apps that do not use WebKit may not be covered. No iPhone has shown it yet.
5. The authorization may read as missing right after a launch, even when it still holds. flust then says that it can't confirm the filter, even if it is active ([0057](../decisions/0057-ios-content-filter.md#update-2026-12-22-the-screens)). To check on a real iPhone.
6. After an update of flust that changes the 45 names, the filter keeps the earlier ones until it is turned off and on again.

### Requirements

The Family Controls capability is not available to free personal teams, even in development. Distribution needs the Family Controls (Distribution) entitlement, which Apple approved on 24 December 2026 for the association's team, so for `org.fnyxgroup.flust` and `org.fnyxgroup.flust.dev`. No extension ships.

### Rejected

| Option                                | Why                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| iOS 26 URL filter with a PIR server   | A server to host and monitor, an uncertain export entitlement. To revisit after 1.0 |
| Local VPN                             | Not meant for filtering, and it takes the only VPN slot                             |
| DNS settings to a resolver            | The resolver sees everything, against the promise of flust                          |
| Content filter or DNS proxy extension | Supervised devices and child accounts only                                          |
| Safari content blocker                | Safari only, turned off in one step                                                 |

## Lists

Permissive licenses only, committed in this repository and compiled at build. There is no download at runtime and no separate repository. Lists ship with app updates. [lists/README.md](../../lists/README.md) explains how to change them.

### Sources

| Source                             | Content                                                                                                                                    | Size                                                      | License   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | --------- |
| ShadowWhisperer                    | Adult sites, from its author's script and manual additions                                                                                 | 213,982 domains, 191,346 of them in no other adult source | Unlicense |
| Sinfonietta                        | Adult sites                                                                                                                                | 61,155 domains, 32,245 in no other                        | MIT       |
| 4skinSkywalker                     | Adult sites                                                                                                                                | 70,174 domains, 46,778 in no other                        | MIT       |
| aegis, ai-adult and VPN categories | AI adult sites, VPN and proxy providers                                                                                                    | 69 AI domains, 235 VPN domains                            | CC0       |
| flust AI list                      | AI nudify and deepfake sites no source covers. The known ones, such as Clothoff and DeepNude, come from aegis                              | Empty to start                                            | MPL-2.0   |
| flust bypass list                  | DoH and DoT providers from Chromium's and Firefox's provider lists and from the pages of the largest others, and the Firefox canary domain | 79 names                                                  | MPL-2.0   |

Together 303,892 domains, 2.7 MB once compiled. The 20 large sites tested while designing the filter are all blocked. What is missing is mostly the long tail of small sites and mirrors, filled over time by our own lists and user reports. The sizes in the table were measured on 19 November 2026 by the build step, the total on 1 January 2027.

Sinfonietta and 4skinSkywalker do not document their sources. They stay in, since their MIT license is explicit and without them two large sites tested get through.

The lists block sites whose main purpose is adult content, not general platforms that hold some, as with Reddit and X. The exceptions therefore take out `vk.com`, `ok.ru`, `4chan.org`, `9gag.com` and `deviantart.com`, which the MIT sources list. They also take out domains that aegis's VPN category lists but that carry far more than a VPN: antivirus vendors, whose updates and accounts use them, and `proton.me`, shared by Proton Mail, Drive and Pass. `protonvpn.com` stays blocked. The same rule takes out 16 general AI chat and companion apps that aegis's AI category lists, such as `character.ai`, `replika.com` and `novelai.net`: their main purpose is not sexual. Those first 33 exceptions remove 43 names.

Sources also list sites that help people quit pornography, such as `stopporn.fr` and `saauk.info`, and a few charities and therapy practices. The exceptions take them out. An exception says that a site is not adult content, not that flust recommends it.

On 28 December 2026, 88 more took out ordinary sites that a source lists, most of them 4skinSkywalker alone: governments, universities, newspapers, shops, software, and services that links, forms or sign-ins of other sites go through, such as `qualtrics.com` or `branch.io`. They were found by comparing the lists with the official websites that Wikidata gives, and by reading the names of the most visited sites that only one source blocks. No site was opened. What was not plain stays blocked: forums, dating, image and file hosts, betting, health, and companies whose only part is advertising or measurement.

Fourteen names are removed alone, and the names under them stay as the sources give them. Some give names under them to shops, artists or members, such as `booth.pm`, or have adult pages there, such as `softonic.com`. Four are public suffixes, under which anyone registers, or every body of a government: `gob.mx`, `bologna.it`, `tochigi.jp` and `duckdns.org`. A blocked one blocks every site under it, so the build fails when a public suffix stays blocked, except `sex.hu`, `sex.pl` and `szex.hu`, which are there for adult sites. The list of public suffixes is the one of [publicsuffix.org](https://publicsuffix.org/list/), under MPL-2.0, which only the build reads. Together the 150 exceptions remove 276 names.

`pnpm test` also fails when the lists block one of the 8,818 common sites of `test/fixtures/common-sites.txt`, from Wikidata, under CC0, apart from `playboy.com` and `torproject.org`.

AI chat built for sex, such as JanitorAI and chub.ai, stays blocked under AI porn. Lot 1 had a separate AI companions category, off by default. Lot 2 removed it with its list and its strings, and its domains became exceptions.

### Excluded

These are never committed, compiled or copied by hand. The check of the build step fails when any line of a source's provenance names one, when a license carries copyleft or share-alike terms, or when a comment in any list names one. A domain copied by hand without naming its origin cannot be told apart: every entry of our own lists carries its source, and review does the rest.

| Source       | Why                                                                          |
| ------------ | ---------------------------------------------------------------------------- |
| oisd, HaGeZi | GPL-3.0                                                                      |
| Bon-Appetit  | CC BY-SA 4.0, share-alike                                                    |
| StevenBlack  | Its sources have mixed licenses, and 97% of its porn list is already covered |
| UT1          | About 4.6 million domains, too large for the app                             |

The bypass list is written from primary sources, such as provider documentation and Chromium's DoH provider list, never from HaGeZi.

### Layout

```
lists/
  README.md
  sources/
    shadowwhisperer/   list, LICENSE, PROVENANCE
    sinfonietta/       list, LICENSE, PROVENANCE
    4skinskywalker/    list, LICENSE, PROVENANCE
    aegis/             ai-adult, vpn, LICENSE, PROVENANCE
  flust/
    ai-nudify.txt
    bypass.txt
    exceptions.txt
    exceptions-alone.txt
    google-domains.txt
  ios/
    candidates.txt
  public-suffixes/     list, LICENSE, PROVENANCE
```

`PROVENANCE` holds the source URL, the commit, the date, the license and, for each file, its path upstream and its SHA-256. Our own lists hold one domain per line, with its source and the date it was checked in a comment.

```
cloth-off.io    # aegis ai-adult, checked 2026-11-19
```

An exception removes a domain and every name under it from the blocking categories, or the domain alone when it is in `exceptions-alone.txt`. Since the filter also matches a name's parents, the build fails on an exception under a name that stays blocked: it would unblock nothing.

`ios/candidates.txt` holds one line per candidate of the iPhone filter: the name, its group, the files that bring it, the day it was classified, and what Apple's filter does with it by itself, with the iOS version of the test. A line at the top records whether blocking a name blocks its subdomains.

```
subdomains          untested  -
cloth-off.io        1  aegis/ai-adult  2026-12-19  untested  -   # name: cloth off
```

### Categories

| Category  | While the filter is on | Platforms                              |
| --------- | ---------------------- | -------------------------------------- |
| Adult     | Always blocked         | Android, iPhone through Apple's filter |
| AI nudify | Always blocked         | Android, iPhone within the 45 domains  |
| Bypass    | Always blocked         | Android, as strict mode                |

### Build step

`scripts/build-lists.ts`, run by the filter module's Gradle build in the builds that ship the filter:

1. Check the layout, the licenses and the provenance, and fail if a source has no permissive license file, or if anything comes from an excluded list.
2. Read every list, lowercase it, convert it to Punycode, drop invalid entries and duplicates, and remove the exceptions. Today the invalid entries are six lines of the sources, 1 in 4skinskywalker and 5 in sinfonietta, that hold an IP address rather than a name, which a filter that works on names cannot use. Fail on a public suffix that stays blocked, or that `exceptions.txt` would open with every name under it.
3. Sort each domain into its category.
4. Write one compact file into the APK: the first 8 bytes of each domain's SHA-256, with a byte of categories, sorted for a binary search. The domains themselves are not readable in the app.
5. With `--ios`, select the 45 iPhone domains by the rule of [0057](../decisions/0057-ios-content-filter.md#choosing-the-45-domains), in `scripts/lists/ios.ts`, and write them as readable names into `modules/flust-filter/ios/FilterDomains.swift`, a Swift array of the filter's pod that the iPhone app alone compiles. The file is committed, so a change of the 45 shows in review. The step fails on a candidate of the AI nudify category without a line or a group in `lists/ios/candidates.txt`, on a line that is no longer a candidate, on sources that are not the files bringing the name, and on more than 45 names. Free places go only to the adult and AI nudify sites of the test set that Apple's filter lets through, never to its most visited sites, which are there to catch false positives and are never blocked. The selection itself leaves those out, from the category each site of the test set carries. The repository has no file of the test set yet, so no free place is filled.

`pnpm test` runs the same check on every pull request, builds the 45 names from the committed lists and fails when the committed Swift file differs.

Every build compiles the lists from lot 2, so `lists/`, `scripts/lists/` and `scripts/build-lists.ts` trigger the native builds of [0037](../decisions/0037-ci-native-builds.md), and so does the Swift file, under `modules/`.

### Updating

`scripts/update-list-source.sh` fetches the latest version of a source and updates its `PROVENANCE`. The change is reviewed in a pull request like code. Our own lists change by adding a line with its source. A Licenses screen in About shows the license text of every source, and a test fails when a source's `LICENSE` changes until the app's copy follows. On the iPhone it shows the sources of the 45 names only, and a test fails when they differ from the sources marked for the iPhone.

A change to the AI nudify category also changes `lists/ios/candidates.txt`: a new candidate gets its line and its group, and a name that is no longer one loses its line. A test on a real iPhone is recorded on the candidate's line, `blocked` or `allowed` with the iOS version, in place of `untested  -`, and the subdomains test on the `subdomains` line. Reclassifying changes the group, the day and the comment. The 45 names are then written again with `scripts/build-lists.ts --ios`. The steps are in [lists/README.md](../../lists/README.md#the-iphone-candidates).

## Delivery

| Lot            | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Done when                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1, the engine  | This design in the repository, the lists and their build step, the Kotlin filter module, strict mode, SafeSearch, the release check that pairs `INTERNET` with the filter's VPN service, all behind a development setting                                                                                                                                                                                                                                  | The filter blocks on the emulator behind a development setting |
| 2, the product | Onboarding step, settings screen, 20-minute delay, filter inactive states, `INTERNET` and the VPN service in the production build, the decision on `ACCESS_NETWORK_STATE`, `lists/` in the native build triggers, Maestro flows, Licenses screen, Play declaration, a start at boot that Android refuses shown as such rather than as an error                                                                                                             | Someone who does not know the app turns the filter on alone    |
| 3, iPhone      | Screen Time module in Swift, the 45 domains and their file, the private browsing notice, launch check, the wait without the date, the same screens as lot 2                                                                                                                                                                                                                                                                                                | The filter works on a test iPhone through TestFlight           |
| 4, the field   | The test plan on real phones, website wording per platform, store declarations, a check on real networks of the lookup timeouts when no resolver can be reached ([0045](../decisions/0045-resolver-chain.md)). Done before the store release: the lists and the system certificates read off the main thread at each tunnel start, the status read from memory, and the Licenses screen covering the JavaScript and native dependencies shipped in the APK | Both platforms pass the test plan                              |

## Store requirements

Every app that uses VpnService fills a declaration in the Play Console, with an in-app disclosure shown before consent and two videos of 90 seconds or less, one of the VPN in use and one of the disclosure. The foreground service type of the VPN service is declared there too. [Google Play VpnService declaration](../release/google-play-vpn-declaration.md) holds the proposed category, the disclosure, the foreground service declaration, the Data safety answers and the video scripts. The category stays open until comparable apps are compared.

On Apple's side, the association is enrolled in the Apple Developer Program, with the annual fee waived, and has the Family Controls (Distribution) entitlement for both identifiers since 24 December 2026 ([Release](../development/release.md#iphone-entitlement)). The Account Holder confirms the waiver again at each yearly renewal, and it ends if the association signs the Paid Applications Agreement.

## Test plan

Real phones, with a fixed set of domains. It holds about a hundred common adult sites, the AI list, and the 500 most visited sites to find false positives. The emulator part of the Android plan is in the [manual checklist](../development/manual-checklist.md#content-filter-on-the-emulator).

### Android

1. Chrome, Firefox, Brave, Edge, Samsung Internet and Opera, each with DoH off, automatic and custom. Chrome with a custom provider stops browsing, and the help line says how to fix it.
2. Private DNS off, automatic and strict, and flust detects strict.
3. An app that queries 8.8.8.8 directly.
4. Another VPN app installed and turned on.
5. Reboot, force stop, Clear data, clock changed during the delay, reboot during the delay.
6. Swipe flust from recents and close all recents: the filter keeps blocking. A full day with the screen off: the filter still blocks, on Xiaomi and on every other brand at hand ([0047](../decisions/0047-filter-foreground-service.md)).
7. Wi-Fi, mobile data, an IPv6-only network, a network that blocks port 853, and one that blocks the resolvers on port 443 too.
8. SafeSearch shows its restricted mode on Google, Bing, DuckDuckGo, Brave Search, Ecosia and YouTube. On Brave Search and Ecosia, images still load, and `ecosia.org` typed without `www` is restricted too. On DuckDuckGo, the names listed under [SafeSearch](#safesearch) are restricted like the main site.
9. The module opens sockets only to the resolver.
10. A day of normal use with no lost connection and no unusual battery drain.
11. The cost of loading the lists and of a lookup on a low-end phone.

### iPhone

1. Coverage of Apple's automatic filter on the test set, AI sites included, in Safari, Chrome, Firefox and the in-app browsers of Instagram and Reddit.
2. The filter keeps blocking at 45 domains.
3. Removing the authorization in the Settings, with and without Face ID, then detection when flust opens.
4. The activation screen tells about Safari private browsing before the filter can be turned on, and private browsing is back once it is off.
5. Whether blocking a name blocks its subdomains, recorded on the `subdomains` line of `lists/ios/candidates.txt`.
6. Which candidates Apple's filter blocks by itself, recorded on their lines of `lists/ios/candidates.txt`.
7. What the store holds after flust is removed and installed again, and after everything is erased.
8. The 45 names, read back by the app right after the filter is turned on: the state is `current`, and not `other` with names that read as nothing.
9. With the filter on, the authorization removed in the Settings, then everything erased: the erase finishes and the onboarding starts.
10. The date moved during the delay, and a reboot during the delay, with a short and a long time since boot.
11. Whether apps can be deleted while the setting that keeps them is on, and again once it is off ([Manual checklist](../development/manual-checklist.md#ios)).

## References

1. [Google Play, VpnService policy](https://support.google.com/googleplay/android-developer/answer/12564964)
2. [Apple, What's new in Screen Time API, WWDC22](https://developer.apple.com/videos/play/wwdc2022/110336)
3. [Apple forums, web domain limit in Screen Time](https://developer.apple.com/forums/thread/730444)
4. [Apple forums, Family Controls needs a paid team](https://developer.apple.com/forums/thread/764682)
5. [Apple forums, Family Controls entitlement for distribution](https://developer.apple.com/forums/thread/829311)
6. [Quad9, how Quad9 handles your data](https://quad9.net/news/blog/how-quad9-handles-your-data-2025/), [service addresses](https://quad9.net/service/service-addresses-and-features/), [Farewell, France](https://quad9.net/news/blog/au-revoir-france/)
7. [ShadowWhisperer block lists](https://github.com/ShadowWhisperer/BlockLists)
8. [aegis block list](https://github.com/0xDarkMatter/aegis-blocklist)
9. [Chromium, DoH provider list](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/net/dns/public/doh_provider_entry.cc)
10. [RFC 7858, DNS over TLS](https://www.rfc-editor.org/rfc/rfc7858), [RFC 8484, DNS over HTTPS](https://www.rfc-editor.org/rfc/rfc8484), [RFC 9113, HTTP/2](https://www.rfc-editor.org/rfc/rfc9113) and [RFC 7541, HPACK](https://www.rfc-editor.org/rfc/rfc7541)
11. [DNS.SB, DNS over TLS](https://dns.sb/dot), [DNS over HTTPS](https://dns.sb/doh) and [privacy policy](https://dns.sb/privacy)
12. [Cloudflare, 1.1.1.1 for Families](https://developers.cloudflare.com/1.1.1.1/setup/) and [its resolver's privacy commitments](https://developers.cloudflare.com/1.1.1.1/privacy/public-dns-resolver/)
