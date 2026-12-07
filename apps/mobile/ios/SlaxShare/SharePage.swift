import Foundation
import UniformTypeIdentifiers

struct SharePage {
    static let propertyListIdentifier = UTType.propertyList.identifier
    let title: String?
    let url: String?

    init(results: [String: Any]) {
        title = results["title"] as? String
        if let value = results["url"] as? String,
           let parsed = URL(string: value),
           ["http", "https"].contains(parsed.scheme?.lowercased() ?? ""),
           let host = parsed.host, !host.isEmpty {
            url = value
        } else {
            url = nil
        }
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
