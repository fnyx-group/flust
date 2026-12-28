package org.fnyxgroup.flust.filter

// Search engine names answered with a CNAME to their restricted version, as each engine
// documents for networks that force SafeSearch.
object SafeSearch {
  const val GOOGLE = "forcesafesearch.google.com"
  const val BING = "strict.bing.com"
  const val DUCKDUCKGO = "safe.duckduckgo.com"
  const val BRAVE = "forcesafe.search.brave.com"
  const val ECOSIA = "strict-safe-search.ecosia.org"
  const val YOUTUBE_MODERATE = "restrictmoderate.youtube.com"
  const val YOUTUBE_STRICT = "restrict.youtube.com"

  // Bing documents www.bing.com, and edgeservices.bing.com for the search of Edge's sidebar. www2 and
  // www4 serve the same search, and the restricted server answers for both.
  private val BING_NAMES = setOf("bing.com", "www.bing.com", "www2.bing.com", "www4.bing.com", "edgeservices.bing.com")

  // Google's search over IPv4 or IPv6 alone, outside its list of domains.
  private val GOOGLE_NAMES = setOf("ipv4.google.com", "ipv6.google.com")

  // DuckDuckGo documents duckduckgo.com alone. The other names serve the same search, and its
  // restricted server answers for each of them. They were found by trying likely names, so there
  // may be more.
  private val DUCKDUCKGO_NAMES = setOf(
    "duckduckgo.com",
    "www.duckduckgo.com",
    "start.duckduckgo.com",
    "noai.duckduckgo.com",
    "html.duckduckgo.com",
    "lite.duckduckgo.com",
    "beta.duckduckgo.com",
    "next.duckduckgo.com",
    "ac.duckduckgo.com",
    "i.duckduckgo.com",
    "r.duckduckgo.com",
    "news.duckduckgo.com",
    "tor.duckduckgo.com",
    "store.duckduckgo.com",
  )

  // One name each: Brave asks not to override the names under it, and the bare ecosia.org only
  // redirects to www.
  private const val BRAVE_NAME = "search.brave.com"
  private const val ECOSIA_NAME = "www.ecosia.org"

  // Brave's second search site. It does not lock safe search, and the restricted server has no
  // certificate for its name, so a rewrite would only show an error.
  private const val BRAVE_NOAI_NAME = "noai.search.brave.com"

  private val YOUTUBE_NAMES = setOf(
    "www.youtube.com",
    "m.youtube.com",
    "youtubei.googleapis.com",
    "youtube.googleapis.com",
    "www.youtube-nocookie.com",
  )

  // A search site that cannot be restricted, on an engine that works under another name.
  fun blocks(name: String): Boolean = name == BRAVE_NOAI_NAME

  // Google's search domains come from lists/flust/google-domains.txt, with or without www.
  fun target(name: String, youtube: YouTubeLevel, isGoogleDomain: (String) -> Boolean): String? =
    when {
      name in BING_NAMES -> BING
      name in DUCKDUCKGO_NAMES -> DUCKDUCKGO
      name == BRAVE_NAME -> BRAVE
      name == ECOSIA_NAME -> ECOSIA
      name in YOUTUBE_NAMES -> if (youtube == YouTubeLevel.STRICT) YOUTUBE_STRICT else YOUTUBE_MODERATE
      name in GOOGLE_NAMES || isGoogleDomain(name.removePrefix("www.")) -> GOOGLE
      else -> null
    }
}
