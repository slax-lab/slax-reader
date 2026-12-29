package com.slax.reader.extension

import java.net.URL

private val webLink = Regex("""(?i)(?<![a-z0-9+.-])https?://[^\s\p{Z}\u200B<>"“”`。）》」】]+""")

private fun withoutProse(value: String): String {
  val punctuation = if ('?' in value || '#' in value) ".,'‘’…" else ".,;:!?'‘’…，、；：！？"
  val link = value.trimEnd { it in punctuation }
  val close = link.last()
  val open = when (close) {
    ')' -> '('
    ']' -> '['
    '}' -> '{'
    else -> return link
  }
  val extra = link.count { it == close } - link.count { it == open }
  val trailing = link.takeLastWhile { it == close }.length
  return link.dropLast(extra.coerceIn(0, trailing)).trimEnd { it in punctuation }
}

internal fun firstSharedUrl(text: String): String? {
  val input = text.trim()
  return webLink.findAll(input).firstNotNullOfOrNull { match ->
    // A full-width comma can start prose after an ASCII link or belong to a Chinese query.
    val boundary = match.value.indexOfFirst { it.code > 127 }
    val link = if (boundary >= 0 && match.value[boundary] in "，、；：！？") match.value.take(boundary) else match.value
    val value = if (link == input) input else withoutProse(link)
    val parsed = runCatching { URL(value) }.getOrNull() ?: return@firstNotNullOfOrNull null
    if (parsed.host.isNullOrBlank() || parsed.port > 65535) null else parsed.protocol + value.substring(value.indexOf(':'))
  }
}
