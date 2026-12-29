package com.slax.reader.extension

import java.net.URI

private val webLink = Regex("""(?i)(?<![a-z0-9+.-])https?://[^\s<>"“”]+""")

internal fun firstSharedUrl(text: String): String? =
  webLink.findAll(text).firstNotNullOfOrNull { match ->
    val value = match.value
    val parsed = runCatching { URI(value).toURL() }.getOrNull() ?: return@firstNotNullOfOrNull null
    if (parsed.host.isBlank()) null else parsed.protocol + value.substring(value.indexOf(':'))
  }
