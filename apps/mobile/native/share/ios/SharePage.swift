import Foundation
import UniformTypeIdentifiers

struct SharePage {
    static let propertyListIdentifier = UTType.propertyList.identifier
    static let plainTextIdentifiers = [UTType.utf8PlainText.identifier, UTType.plainText.identifier]
    let title: String?
    let url: String?

    init(results: [String: Any]) {
        title = results["title"] as? String
        url = (results["url"] as? String).flatMap(Self.webURL)
    }

    static func textIdentifier(for provider: NSItemProvider) -> String? {
        // HTML also conforms to public.text. Only accept the generic type when explicitly offered.
        plainTextIdentifiers.first(where: provider.hasItemConformingToTypeIdentifier)
            ?? provider.registeredTypeIdentifiers.first { $0 == UTType.text.identifier }
    }

    static func string(from item: NSSecureCoding?) -> String? {
        if let url = item as? URL { return url.absoluteString }
        if let data = item as? Data { return String(data: data, encoding: .utf8) }
        if let attributed = item as? NSAttributedString { return attributed.string }
        return item as? String
    }

    static func webURL(_ value: String) -> String? {
        guard !value.contains(where: \.isWhitespace),
              let parsed = URL(string: value), let scheme = parsed.scheme?.lowercased(),
              ["http", "https"].contains(scheme), let host = parsed.host, !host.isEmpty,
              (parsed.port ?? 0) <= 65535 else { return nil }
        return scheme + value.dropFirst(scheme.count)
    }

    private static func withoutProse(_ value: Substring) -> Substring {
        var link = value
        let punctuation = link.contains("?") || link.contains("#") ? ".,'‘’…" : ".,;:!?'‘’…，、；：！？"
        while let last = link.last, punctuation.contains(last) { link.removeLast() }
        let pairs: [Character: Character] = [")": "(", "]": "[", "}": "{"]
        if let close = link.last, let open = pairs[close] {
            var extra = link.filter { $0 == close }.count - link.filter { $0 == open }.count
            while extra > 0, link.last == close {
                link.removeLast()
                extra -= 1
            }
            while let last = link.last, punctuation.contains(last) { link.removeLast() }
        }
        return link
    }

    static func firstLink(in text: String) -> String? {
        let input = text.trimmingCharacters(in: .whitespacesAndNewlines)
        var remaining = input[...]
        while let range = remaining.range(of: #"(?i)(?<![a-z0-9+.-])https?://[^\s\p{Z}\u200B<>"“”`。）》」】]+"#, options: .regularExpression) {
            var candidate = remaining[range]
            // A full-width comma can start prose after an ASCII link or belong to a Chinese query.
            if let boundary = candidate.firstIndex(where: { !$0.isASCII }), "，、；：！？".contains(candidate[boundary]) {
                candidate = candidate[..<boundary]
            }
            let value = candidate == input ? input : String(withoutProse(candidate))
            if let url = webURL(value) { return url }
            remaining = remaining[range.upperBound...]
        }
        return nil
    }

    static func preferredTitle(safari: String?, host: String?) -> String? {
        usableTitle(safari) ?? usableTitle(host)
    }

    private static func usableTitle(_ candidate: String?) -> String? {
        guard let title = candidate?.trimmingCharacters(in: .whitespacesAndNewlines), !title.isEmpty,
              !title.unicodeScalars.contains(where: { $0.value < 32 || $0.value == 127 }) else { return nil }
        if let url = URLComponents(string: title),
           ["http", "https"].contains(url.scheme?.lowercased() ?? ""),
           let host = url.host, !host.isEmpty { return nil }
        return String(title.prefix(512))
    }
}
