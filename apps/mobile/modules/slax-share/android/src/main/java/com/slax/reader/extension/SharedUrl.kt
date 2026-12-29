package com.slax.reader.extension

import java.net.URL

private val webLink = Regex("""(?i)(?<![a-z0-9+.-])https?://[^\s<>"“”]+""")

private fun withoutProse(value: String): String {
  val link = value.takeWhile { it !in "`‘’。，、；：！？）》」】" }.trimEnd { it in ".,;:!?'…" }
  val close = link.last()
  val open = when (close) {
    ')' -> '('
    ']' -> '['
    '}' -> '{'
    else -> return link
  }
  val extra = link.count { it == close } - link.count { it == open }
  return link.dropLast(extra.coerceIn(0, link.takeLastWhile { it == close }.length))
}

internal fun firstSharedUrl(text: String): String? {
  val input = text.trim()
  return webLink.findAll(input).firstNotNullOfOrNull { match ->
    val value = if (match.value == input) input else withoutProse(match.value)
    val parsed = runCatching { URL(value) }.getOrNull() ?: return@firstNotNullOfOrNull null
    if (parsed.host.isNullOrBlank() || parsed.port > 65535) null else parsed.protocol + value.substring(value.indexOf(':'))
  }
}
