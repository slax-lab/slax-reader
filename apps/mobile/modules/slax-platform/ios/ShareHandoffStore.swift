import CryptoKit
import Foundation

struct ShareHandoff: Codable {
  let id: UUID
  let url: String
  let title: String?
  let rejectedSession: String?

  func bridgeValue(origin: String, token: String) -> [String: Any] {
    var value: [String: Any] = ["id": id.uuidString, "url": url, "requiresSignIn": requiresSignIn(origin: origin, token: token)]
    if let title { value["title"] = title }
    return value
  }

  func requiresSignIn(origin: String, token: String) -> Bool {
    guard let rejectedSession else { return false }
    return rejectedSession == Self.sessionFingerprint(origin: origin, token: token)
  }

  static func sessionFingerprint(origin: String, token: String) -> String? {
    guard let url = URLComponents(string: origin), let scheme = url.scheme?.lowercased(),
      let host = url.host?.lowercased(), ["http", "https"].contains(scheme) else { return nil }
    let port = url.port ?? (scheme == "https" ? 443 : 80)
    let scopedToken = "\(scheme)://\(host):\(port)\u{0}\(token)"
    return SHA256.hash(data: Data(scopedToken.utf8)).map { String(format: "%02x", $0) }.joined()
  }
}

struct ShareHandoffStore {
  enum InvalidLink: Error { case invalid }

  let directory: URL

  static func appGroup() throws -> Self {
    guard let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.app.slax.reader") else {
      throw CocoaError(.fileReadNoPermission)
    }
    return Self(directory: container.appendingPathComponent("PendingShareLinks", isDirectory: true))
  }

  func keep(url: String, title: String?, rejectedSession: String? = nil) throws -> ShareHandoff {
    guard url.utf8.count <= 16_384,
      !url.unicodeScalars.contains(where: { $0.value <= 32 || $0.value == 127 || $0.value == 92 }),
      url.range(of: "%0[0ad]", options: [.regularExpression, .caseInsensitive]) == nil,
      let parsed = URLComponents(string: url),
      ["http", "https"].contains(parsed.scheme?.lowercased() ?? ""),
      let host = parsed.host, !host.isEmpty, parsed.user == nil, parsed.password == nil else { throw InvalidLink.invalid }
    let safeTitle = title.flatMap { value in
      value.unicodeScalars.contains(where: { $0.value < 32 || $0.value == 127 }) ? nil : String(value.prefix(512))
    }
    let record = ShareHandoff(id: UUID(), url: url, title: safeTitle, rejectedSession: rejectedSession)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    try JSONEncoder().encode(record).write(to: file(record.id), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    return record
  }

  func pending() throws -> [ShareHandoff] {
    do {
      let paths = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: [.creationDateKey], options: [.skipsHiddenFiles])
      let entries = try paths.compactMap { path -> (record: ShareHandoff, createdAt: Date)? in
        guard path.pathExtension == "json", let id = UUID(uuidString: path.deletingPathExtension().lastPathComponent) else { return nil }
        let record = try JSONDecoder().decode(ShareHandoff.self, from: Data(contentsOf: path))
        guard record.id == id else { throw CocoaError(.fileReadCorruptFile) }
        return (record, try path.resourceValues(forKeys: [.creationDateKey]).creationDate ?? .distantPast)
      }
      return entries.sorted { $0.createdAt < $1.createdAt }.map(\.record)
    } catch let error as CocoaError where error.code == .fileReadNoSuchFile || error.code == .fileNoSuchFile {
      return []
    }
  }

  func remove(_ id: UUID) throws {
    do {
      try FileManager.default.removeItem(at: file(id))
    } catch let error as CocoaError where error.code == .fileNoSuchFile {
      return
    }
  }

  private func file(_ id: UUID) -> URL {
    directory.appendingPathComponent(id.uuidString).appendingPathExtension("json")
  }
}
