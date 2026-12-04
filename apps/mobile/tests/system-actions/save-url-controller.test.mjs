import test from 'node:test';
import assert from 'node:assert/strict';
import {SaveURLController, validateSaveURL} from '../../src/system-actions/controller.ts';

const tick = () => new Promise(resolve => setImmediate(resolve));
const invocation = (id, url = 'https://example.com/a') => ({id, name: 'saveURL', params: {url, title: 'Example'}, createdAt: 1});
function setup({save = async () => ({bmId: '1'}), initial = []} = {}) {
  let entries = initial, owner = null, ready = true;
  const removed = [], calls = [], removedShares = [];
  const controller = new SaveURLController({journal: {async read() {return structuredClone(entries);}, async write(value) {entries = structuredClone(value);}},
    async save(...args) {calls.push(args); return save(...args);}, async removeInvocation(id, source) {(source === 'share' ? removedShares : removed).push(id);}, currentOwner: () => owner, ready: () => ready});
  return {controller, calls, removed, removedShares, get entries() {return entries;}, owner(value) {owner = value;}, ready(value) {ready = value;}};
}
const account = {userId: 'u1', origin: 'https://api.example', generation: 'g1'};

test('rejects unsafe or malformed save URLs', () => {
  for (const url of ['javascript:alert(1)', 'https://user:pass@example.com', 'https://example.com/\nfoo', 'not a URL']) assert.equal(validateSaveURL(url), null);
  assert.equal(validateSaveURL('https://example.com/a'), 'https://example.com/a');
});

test('cold unknown-owner invocation is journaled, requires explicit claim, and duplicate delivery completes once', async () => {
  const f = setup(); f.owner(account);
  await f.controller.receive([invocation('i1')]);
  assert.equal(f.entries[0].owner, null); assert.equal(f.calls.length, 0); assert.deepEqual(f.removed, []);
  await f.controller.claim('i1', account);
  assert.equal(f.calls.length, 1); assert.equal(f.entries[0].status, 'complete'); assert.deepEqual(f.removed, ['i1']);
  await f.controller.receive([invocation('i1')]);
  assert.equal(f.calls.length, 1); assert.deepEqual(f.removed, ['i1']);
});

test('share handoff replay uses the native acknowledgement and discarding does not dispatch a save', async () => {
  const f = setup();
  const share = {...invocation('share-saved', 'https://example.com/a?q=1#section'), source: 'share'};
  const discarded = {...invocation('share-discarded'), source: 'share'};
  await f.controller.receive([share, discarded, share]);
  assert.equal(f.entries.length, 2);
  assert.equal(f.calls.length, 0);
  f.owner(account);
  await f.controller.contextChanged();
  assert.equal(f.calls.length, 0);
  await f.controller.claim(share.id, account);
  await f.controller.discard(share.id);
  assert.equal(f.entries.find(item => item.id === share.id).status, 'complete');
  await f.controller.discard(discarded.id);
  await f.controller.receive([share, discarded]);
  assert.deepEqual(f.calls.map(args => args.slice(0, 2)), [['https://example.com/a?q=1#section', 'Example']]);
  assert.deepEqual(f.removedShares, [share.id, discarded.id]);
  assert.deepEqual(f.removed, []);
});

test('pending Share receipts coalesce by validated URL across replay, keeping position and the first useful title', async () => {
  const url = 'https://example.com/shared?a=1#first';
  const older = {id: 'first', url, title: '  ', source: 'share', owner: null, status: 'pending'};
  const duplicate = {id: 'older-copy', url, title: 'First useful title', source: 'share', owner: null, status: 'pending'};
  const f = setup({initial: [older, duplicate]}); f.owner(account);
  const share = (id, url, title) => ({id, name: 'saveURL', params: {url, title}, source: 'share'});
  const incoming = [
    share('new-copy', 'HTTPS://EXAMPLE.COM:443/shared?a=1#first', 'Later title'),
    share('different-fragment', 'https://example.com/shared?a=1#second'),
    share('different-query', 'https://example.com/shared?a=2#first'),
    invocation('shortcut', url),
  ];
  await f.controller.receive(incoming);
  await f.controller.receive(incoming);
  assert.deepEqual(f.entries.filter(item => item.status === 'pending').map(item => [item.id, item.title]), [
    ['first', 'First useful title'], ['different-fragment', undefined], ['different-query', undefined], ['shortcut', 'Example'],
  ]);
  assert.deepEqual(f.removedShares, ['older-copy', 'new-copy']);
  assert.equal(f.calls.length, 0);
});

test('a confirmed Share batch binds its selected links before the first save and retries only its failures', async () => {
  let finishFirst, failSecond = true;
  const firstURL = 'https://example.com/first', secondURL = 'https://example.com/second';
  const f = setup({save: async url => {
    if (url === firstURL) return new Promise(resolve => {finishFirst = resolve;});
    if (url === secondURL && failSecond) throw new Error('offline');
  }});
  f.owner(account);
  await f.controller.receive(['first', 'second', 'third'].map(id => ({...invocation(id, 'https://example.com/' + id), source: 'share'})));
  const confirming = f.controller.claim(['first', 'second'], account);
  try {
    await tick();
    assert.deepEqual(f.calls.map(args => args[0]), [firstURL]);
    assert.deepEqual(f.entries.map(item => item.owner?.userId), [account.userId, account.userId, undefined]);
  } finally {finishFirst?.();}
  await confirming;
  assert.deepEqual(f.calls.map(args => args[0]), [firstURL, secondURL]);
  assert.deepEqual(f.entries.map(item => item.status), ['complete', 'failed', 'pending']);
  failSecond = false;
  await f.controller.retry({ids: ['first', 'second', 'third'], owner: account});
  assert.deepEqual(f.calls.map(args => args[0]), [firstURL, secondURL, secondURL]);
  assert.deepEqual(f.removedShares, ['first', 'second']);
  const replacement = {...account, generation: 'new-generation', userId: 'new-account'};
  f.owner(replacement);
  await f.controller.discard({ids: ['third'], owner: account});
  assert.equal(f.entries[2].status, 'pending');
  await f.controller.discard({ids: ['third'], owner: replacement});
  assert.equal(f.entries[2].status, 'discarded');
});

test('retryable API failure remains journaled and succeeds only after explicit retry', async () => {
  let fail = true;
  const f = setup({save: async () => {if (fail) throw new Error('offline'); return {bmId: '2'};}}); f.owner(account);
  await f.controller.receive([invocation('i2')]); await f.controller.claim('i2', account);
  assert.equal(f.entries[0].status, 'failed'); assert.equal(f.entries[0].error, 'save_failed'); assert.deepEqual(f.removed, []);
  fail = false; await f.controller.retry('i2');
  assert.equal(f.entries[0].status, 'complete'); assert.deepEqual(f.removed, ['i2']);
});

test('owner replacement aborts in-flight work and fences stale completion', async () => {
  let resolveSave, signal;
  const f = setup({save: (_url, _title, currentSignal) => {signal = currentSignal; return new Promise((resolve, reject) => {resolveSave = resolve; currentSignal.addEventListener('abort', () => reject(currentSignal.reason), {once: true});});}});
  f.owner(account);
  await f.controller.receive([invocation('i3')]);
  const claiming = f.controller.claim('i3', account); await tick();
  f.owner({...account, userId: 'u2', generation: 'g2'});
  await f.controller.contextChanged();
  assert.equal(signal.aborted, true);
  resolveSave({bmId: 'late'}); await claiming; await tick();
  assert.notEqual(f.entries[0].status, 'complete'); assert.deepEqual(f.removed, []);
  f.controller.dispose();
});

test('journal receipt is persisted as processing before API dispatch', async () => {
  let during;
  const f = setup({save: async () => {during = f.entries[0].status; return {};}}); f.owner(account);
  await f.controller.receive([invocation('i4')]); await f.controller.claim('i4', account);
  assert.equal(during, 'processing');
});

test('an unclaimed invocation is invalidated when an established account is replaced', async () => {
  const f = setup(); f.owner(account); await f.controller.contextChanged();
  await f.controller.receive([invocation('i5')]);
  f.owner({...account, userId: 'u2', generation: 'g2'}); await f.controller.contextChanged();
  assert.equal(f.entries[0].status, 'invalid'); assert.equal(f.entries[0].error, 'owner_changed');
  assert.equal(f.calls.length, 0); assert.deepEqual(f.removed, []);
});

test('successful save receipt survives native acknowledgement failure and replay only retries acknowledgement', async () => {
  let failAck = true, acknowledgements = 0, saves = 0, entries = [];
  const controller = new SaveURLController({journal: {async read() {return structuredClone(entries);}, async write(value) {entries = structuredClone(value);}},
    currentOwner: () => account, ready: () => true, save: async () => {saves++;}, removeInvocation: async () => {acknowledgements++; if (failAck) throw new Error('queue unavailable');}});
  await controller.receive([invocation('i6')]); await controller.claim('i6', account);
  assert.equal(entries[0].status, 'complete'); assert.equal(saves, 1); assert.equal(acknowledgements, 1);
  failAck = false; await controller.receive([invocation('i6')]);
  assert.equal(entries[0].status, 'complete'); assert.equal(saves, 1); assert.equal(acknowledgements, 2);
});

test('disposed controller ignores a late journal read', async () => {
  let resolveRead, writes = 0;
  const controller = new SaveURLController({journal: {read: () => new Promise(resolve => {resolveRead = resolve;}), async write() {writes++;}},
    currentOwner: () => account, ready: () => true, save: async () => {}, removeInvocation: async () => {}});
  const work = controller.receive([invocation('i7')]); await tick(); controller.dispose(); resolveRead([]); await work;
  assert.equal(writes, 0);
});

test('a confirmation from the old account cannot claim an unowned share for the replacement account', async () => {
  const f = setup();
  f.owner(account);
  await f.controller.receive([{...invocation('share-old-owner'), source: 'share'}]);
  f.owner({...account, userId: 'u2', generation: 'g2'});
  await f.controller.claim('share-old-owner', account);
  assert.equal(f.calls.length, 0);
  assert.equal(f.entries[0].owner, null);
});

test('new handoffs can enter a full journal by replacing an acknowledged terminal receipt', async () => {
  let entries = Array.from({length: 200}, (_, index) => ({
    id: String(index), url: '', owner: account, status: 'complete', acked: true,
  }));
  const controller = new SaveURLController({
    journal: {async read() {return structuredClone(entries);}, async write(value) {entries = structuredClone(value);}},
    currentOwner: () => account, ready: () => true, save: async () => {}, removeInvocation: async () => {},
  });
  await controller.receive([{...invocation('new-share'), source: 'share'}]);
  assert.equal(entries.length, 200);
  assert.equal(entries.at(-1).id, 'new-share');
  assert.equal(entries.at(-1).owner, null);
  assert.equal(entries[0].id, '1');
});
