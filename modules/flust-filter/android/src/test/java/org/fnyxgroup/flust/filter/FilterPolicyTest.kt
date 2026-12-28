package org.fnyxgroup.flust.filter

import org.junit.Assert.assertEquals
import org.junit.Test

class FilterPolicyTest {
  private fun decide(name: String, config: FilterConfig = FilterConfig(enabled = true)) =
    FilterPolicy(TestData.lists, config).decide(name)

  @Test
  fun blocksTheCategoriesThatAreOn() {
    assertEquals(Decision.Block, decide("adult.example"))
    assertEquals(Decision.Block, decide("Video.Adult.Example."))
    assertEquals(Decision.Block, decide("deepfake.example"))
    assertEquals(Decision.Forward, decide("companion.example"))
    assertEquals(Decision.Forward, decide("adult.example", FilterConfig(adult = false)))
  }

  @Test
  fun forwardsEverythingElse() {
    assertEquals(Decision.Forward, decide("example.org"))
    assertEquals(Decision.Forward, decide(""))
  }

  @Test
  fun letsAnExceptionThroughWithTheNamesUnderIt() {
    val config = FilterConfig(exceptions = setOf("adult.example"))
    assertEquals(Decision.Forward, decide("adult.example", config))
    assertEquals(Decision.Forward, decide("cdn.adult.example", config))
    assertEquals(Decision.Block, decide("adult-two.example", config))
  }

  @Test
  fun keepsStrictModeAboveTheExceptions() {
    val excepted = setOf("doh.example", "use-application-dns.net", "vpn.example")
    assertEquals(Decision.Block, decide("doh.example", FilterConfig(exceptions = excepted)))
    assertEquals(Decision.Block, decide("use-application-dns.net", FilterConfig(exceptions = excepted)))
    assertEquals(Decision.Block, decide("dl.vpn.example", FilterConfig(exceptions = excepted)))
    assertEquals(Decision.Forward, decide("doh.example", FilterConfig(strict = false)))
  }

  @Test
  fun rewritesSearchEnginesToTheirRestrictedVersion() {
    assertEquals(Decision.Rewrite(SafeSearch.GOOGLE), decide("www.google.fr"))
    assertEquals(Decision.Rewrite(SafeSearch.GOOGLE), decide("google.com"))
    assertEquals(Decision.Rewrite(SafeSearch.BING), decide("www.bing.com"))
    assertEquals(Decision.Rewrite(SafeSearch.DUCKDUCKGO), decide("duckduckgo.com"))
    assertEquals(Decision.Rewrite("forcesafe.search.brave.com"), decide("search.brave.com"))
    assertEquals(Decision.Rewrite("strict-safe-search.ecosia.org"), decide("www.ecosia.org"))
    assertEquals(Decision.Rewrite(SafeSearch.YOUTUBE_MODERATE), decide("m.youtube.com"))
    assertEquals(
      Decision.Rewrite(SafeSearch.YOUTUBE_STRICT),
      decide("www.youtube.com", FilterConfig(youtube = YouTubeLevel.STRICT)),
    )
  }

  // Each served its search without SafeSearch.
  @Test
  fun rewritesTheOtherNamesOfTheGoogleAndBingSearches() {
    for (name in listOf("ipv4.google.com", "ipv6.google.com")) {
      assertEquals(name, Decision.Rewrite("forcesafesearch.google.com"), decide(name))
    }
    for (name in listOf("www2.bing.com", "www4.bing.com", "edgeservices.bing.com", "EdgeServices.Bing.com.")) {
      assertEquals(name, Decision.Rewrite("strict.bing.com"), decide(name))
    }
    for (name in listOf("strict.bing.com", "th.bing.com", "www2.google.com.example")) {
      assertEquals(name, Decision.Forward, decide(name))
    }
  }

  @Test
  fun rewritesTheDuckDuckGoNamesKnownToServeTheSearch() {
    val excepted = FilterConfig(exceptions = setOf("duckduckgo.com"))
    val under = listOf(
      "www", "start", "noai", "html", "lite", "beta", "next", "ac", "i", "r", "news", "tor", "store",
    )
    for (name in listOf("duckduckgo.com") + under.map { "$it.duckduckgo.com" }) {
      assertEquals(name, Decision.Rewrite("safe.duckduckgo.com"), decide(name))
      assertEquals(name, Decision.Rewrite("safe.duckduckgo.com"), decide(name, excepted))
    }
  }

  @Test
  fun leavesOtherDuckDuckGoNamesAlone() {
    val names = listOf(
      SafeSearch.DUCKDUCKGO,
      "safe-noai.duckduckgo.com",
      "links.duckduckgo.com",
      "icons.duckduckgo.com",
      "external-content.duckduckgo.com",
      "proxy.duckduckgo.com",
      "duck.ai",
    )
    for (name in names) assertEquals(name, Decision.Forward, decide(name))
  }

  @Test
  fun leavesOtherGoogleNamesAlone() {
    assertEquals(Decision.Forward, decide("mail.google.com"))
    assertEquals(Decision.Forward, decide(SafeSearch.GOOGLE))
    assertEquals(Decision.Forward, decide("www.google.org"))
  }

  @Test
  fun blocksTheBraveSearchSiteThatCannotBeRestricted() {
    assertEquals(Decision.Block, decide("noai.search.brave.com"))
    assertEquals(Decision.Block, decide("NoAI.Search.Brave.com."))
    assertEquals(Decision.Block, decide("noai.search.brave.com", FilterConfig(strict = false)))
    for (excepted in listOf("noai.search.brave.com", "search.brave.com", "brave.com")) {
      val config = FilterConfig(strict = false, exceptions = setOf(excepted))
      assertEquals(excepted, Decision.Block, decide("noai.search.brave.com", config))
      assertEquals(excepted, Decision.Rewrite(SafeSearch.BRAVE), decide("search.brave.com", config))
    }
  }

  @Test
  fun leavesOtherBraveAndEcosiaNamesAlone() {
    val names = listOf(
      "cdn.search.brave.com",
      "imgs.search.brave.com",
      "safe.search.brave.com",
      "school.search.brave.com",
      "brave.com",
      "ecosia.org",
      SafeSearch.BRAVE,
      SafeSearch.ECOSIA,
    )
    for (name in names) assertEquals(name, Decision.Forward, decide(name))
  }

  @Test
  fun keepsSafeSearchForASearchDomainUnderAnException() {
    assertEquals(Decision.Rewrite(SafeSearch.GOOGLE), decide("www.google.com", FilterConfig(exceptions = setOf("google.com"))))
    val excepted = FilterConfig(exceptions = setOf("search.brave.com", "ecosia.org"))
    assertEquals(Decision.Rewrite(SafeSearch.BRAVE), decide("search.brave.com", excepted))
    assertEquals(Decision.Rewrite(SafeSearch.ECOSIA), decide("www.ecosia.org", excepted))
  }
}
