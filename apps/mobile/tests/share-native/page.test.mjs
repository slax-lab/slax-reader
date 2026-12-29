import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

test('native share accepts titled text and preserves Safari URL and title handling', {skip: process.platform !== 'darwin'}, () => {
  const output = mkdtempSync(path.join(tmpdir(), 'slax-share-page-test-'));
  try {
    const source = fileURLToPath(new URL('../../native/share/ios/SharePage.swift', import.meta.url));
    const main = path.join(output, 'main.swift');
    writeFileSync(main, `import Foundation
precondition(SharePage.propertyListIdentifier == "com.apple.property-list")
let exact = "https://example.test/path?value=1#anchor"
let caption = "Title\\n" + exact
let provider = NSItemProvider(object: caption as NSString)
precondition(SharePage.textIdentifier(for: provider) != nil)
let generic = NSItemProvider(item: caption as NSString, typeIdentifier: "public.text")
let html = NSItemProvider(item: Data(caption.utf8) as NSData, typeIdentifier: "public.html")
precondition(SharePage.textIdentifier(for: generic) == "public.text")
precondition(SharePage.textIdentifier(for: html) == nil)
precondition(SharePage.string(from: NSAttributedString(string: caption)) == caption)
precondition(SharePage.string(from: Data(caption.utf8) as NSData) == caption)
precondition(SharePage.string(from: caption as NSString) == caption)
precondition(SharePage.string(from: URL(string: exact)! as NSURL) == exact)
for text in [exact, "Title\\n" + exact, "Title " + exact, "  " + exact + " caption", "https:/// " + exact + " https://other.test"] {
  precondition(SharePage.firstLink(in: text) == exact)
}
for text in ["Read " + exact + ".", "Title (" + exact + ").", "Read '" + exact + "'", "Read \`" + exact + "\`", "标题 " + exact + "。正文", "Title [" + exact + "]"] {
  precondition(SharePage.firstLink(in: text) == exact)
}
for separator in ["。", "\u00a0", "\u2003", "\u3000", "\u200b"] {
  precondition(SharePage.firstLink(in: exact + separator + "正文") == exact)
}
precondition(SharePage.firstLink(in: "Read " + exact + ".)") == exact)
precondition(SharePage.firstLink(in: "标题 https://example.test/a，后续正文") == "https://example.test/a")
precondition(SharePage.firstLink(in: "看看 https://example.test/a?q=1！") == "https://example.test/a?q=1")
precondition(SharePage.firstLink(in: exact + "，后续正文") == exact)
precondition(SharePage.firstLink(in: "https://example.test/story!") == "https://example.test/story!")
for link in ["https://example.test/path?q=a|b", "https://example.test/a?x=1#what?", "https://example.test/a?q=中文，标点#frag", "https://example.test/?q=O’Reilly&edition=2#chap3"] {
  for text in [link, "Title " + link, "Title\\n" + link] { precondition(SharePage.firstLink(in: text) == link) }
}
let withParens = "https://example.test/wiki/Book_(novel)"
precondition(SharePage.firstLink(in: withParens) == withParens)
precondition(SharePage.firstLink(in: "[Title](" + withParens + ")") == withParens)
precondition(SharePage.firstLink(in: "https://example.test:99999/bad " + exact) == exact)
precondition(SharePage.firstLink(in: "News HTTP://example.test/Story") == "http://example.test/Story")
for text in ["Title only", "file:///tmp/a", "://bad", "https:///", "myhttps://example.test"] {
  precondition(SharePage.firstLink(in: text) == nil)
}
let page = SharePage(results: ["title": "A webpage title", "url": exact, "content": ""])
precondition(page.url == exact && page.title == "A webpage title")
precondition(SharePage(results: ["url": "http://localhost:61504/fixture/page"]).url != nil)
precondition(SharePage(results: ["url": "HTTPS://example.test/"]).url != nil)
for value: Any in ["javascript:alert(1)", "file:///tmp/page", "data:text/html,hello", "/relative", "https:///", "", 12] {
  precondition(SharePage(results: ["url": value]).url == nil)
}
precondition(SharePage(results: ["title": "Title without URL"]).title == "Title without URL")
precondition(SharePage(results: ["title": 42, "url": exact]).title == nil)
precondition(SharePage.preferredTitle(safari: " Safari title ", host: "Host title") == "Safari title")
precondition(SharePage.preferredTitle(safari: nil, host: "  Host title  ") == "Host title")
precondition(SharePage.preferredTitle(safari: exact, host: "Host title") == "Host title")
precondition(SharePage.preferredTitle(safari: nil, host: exact) == nil)
precondition(SharePage.preferredTitle(safari: " ", host: "Bad\\u{0}title") == nil)
print("Native Safari preprocessing assertions passed")
`);
    const binary = path.join(output, 'page-test');
    execFileSync('xcrun', ['swiftc', source, main, '-o', binary], {timeout: 60000});
    assert.match(execFileSync(binary, {encoding: 'utf8', timeout: 5000}), /assertions passed/);
  } finally {rmSync(output, {recursive: true, force: true});}
});

test('Safari preprocessing preserves an optional page title and leaves untitled pages to the URL fallback', () => {
  const source = readFileSync(new URL('../../native/share/ios/ExtensionClass.js', import.meta.url), 'utf8');
  const url = 'https://example.test/article';
  function parse(title, ogTitle) {
    const input = {
      document: {
        title,
        URL: url,
        querySelector() { return ogTitle == null ? null : {getAttribute: () => ogTitle}; },
      },
      location: {href: url, pathname: '/article'},
    };
    runInNewContext(source, input);
    let result;
    input.ExtensionPreprocessingJS.run({completionFunction(page) { result = page; }});
    assert.equal(result.url, url);
    return result.title;
  }
  assert.equal(parse(' Document title ', 'Open Graph title'), 'Document title');
  assert.equal(parse('   ', ' Open Graph title '), 'Open Graph title');
  assert.equal(parse('', null), '');
});
