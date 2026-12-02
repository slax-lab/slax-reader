const test = require('node:test');
const assert = require('node:assert/strict');
const {mkdtempSync, writeFileSync, rmSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const {tmpdir} = require('node:os');
const path = require('node:path');

test('Swift share handoff stores independent URL records and removes only the acknowledged ID', {skip: process.platform !== 'darwin'}, () => {
  const work = mkdtempSync(path.join(tmpdir(), 'slax-share-handoff-'));
  try {
    const host = path.join(work, 'Host.swift');
    const binary = path.join(work, 'host');
    writeFileSync(host, `import Foundation
@main struct Host {
  static func main() throws {
    let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
    let store = ShareHandoffStore(directory: root)
    let empty = try store.pending()
    precondition(empty.isEmpty)
    let testToken = "synthetic-test-token-never-persisted"
    let rejectedSession = ShareHandoff.sessionFingerprint(origin: "https://api.example.test/", token: testToken)
    let first = try store.keep(url: "https://example.test/a?q=1#section", title: "Example", rejectedSession: rejectedSession)
    let second = try store.keep(url: "https://example.test/b", title: nil)
    precondition(first.id != second.id)
    let records = try store.pending()
    precondition(Set(records.map { $0.id }) == Set([first.id, second.id]))
    precondition(records.first { $0.id == first.id }?.url == "https://example.test/a?q=1#section")
    precondition(records.first { $0.id == first.id }?.title == "Example")
    let rejected = records.first { $0.id == first.id }!
    precondition(rejected.requiresSignIn(origin: "https://api.example.test", token: testToken))
    precondition(!rejected.requiresSignIn(origin: "https://api.example.test", token: "new-test-token"))
    precondition(!rejected.requiresSignIn(origin: "https://api-beta.example.test", token: testToken))
    precondition(!second.requiresSignIn(origin: "https://api.example.test", token: testToken))
    let file = root.appendingPathComponent(first.id.uuidString).appendingPathExtension("json")
    let text = String(decoding: try Data(contentsOf: file), as: UTF8.self)
    precondition(!text.contains(testToken))
    for unsafe in ["file:///tmp/file", "https://a:b@example.test/", "https://example.test/%0a"] {
      do { _ = try store.keep(url: unsafe, title: nil); fatalError("Invalid link accepted") }
      catch ShareHandoffStore.InvalidLink.invalid {}
    }
    try store.remove(first.id)
    try store.remove(first.id)
    let remaining = try ShareHandoffStore(directory: root).pending()
    precondition(remaining.map { $0.id } == [second.id])
  }
}
`);
    const source = path.resolve(__dirname, '../../../modules/slax-platform/ios/ShareHandoffStore.swift');
    execFileSync('xcrun', ['swiftc', source, host, '-o', binary], {encoding: 'utf8', timeout: 60000});
    assert.equal(execFileSync(binary, [path.join(work, 'pending')], {encoding: 'utf8'}), '');
  } finally {
    rmSync(work, {recursive: true, force: true});
  }
});
