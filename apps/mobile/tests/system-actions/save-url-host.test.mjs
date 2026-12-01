import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {loadComponent, withNativeHost} from '../reader/parity-host.mjs';
import {SaveURLController} from '../../src/system-actions/controller.ts';

const tick = () => new Promise(resolve => setImmediate(resolve));

test('mounted App Intent host presents explicit claim and updates after save completion', async t => {
  await withNativeHost(async host => {
    const journal = {items: [], async read() {return structuredClone(this.items);}, async write(items) {this.items = structuredClone(items);}};
    let owner = {userId: 'u', origin: 'https://api.example', generation: 'g'}, saved = 0;
    const controller = new SaveURLController({journal, currentOwner: () => owner, ready: () => true, removeInvocation: async () => {}, save: async () => {saved++;}});
    const ui = {
      SourceText: ({children, testID}) => React.createElement('div', {'data-testid': testID}, children),
      SourceButton: ({label, onPress, testID}) => React.createElement('button', {'data-testid': testID, onClick: onPress}, label),
      SourceDialog: ({visible, children, title, testID}) => visible ? React.createElement('section', {'data-testid': testID}, title, children) : null,
    };
    const native = {...host.native, Platform: {OS: 'ios'}};
    const {SaveURLHost} = await loadComponent('../../src/system-actions/SaveURLHost.tsx', {
      react: React, 'react-native': native,
      '../components/SourceUI': ui, '../theme': {mobileColors: {text: '#111', mutedText: '#555'}, mobileTypography: {body: {}, metadata: {}}},
    });
    const {withRenderedElement} = await import('../reader/parity-host.mjs');
    const router = {subscribe: () => () => {}, getSnapshot: () => null, receive: async () => {}, discardUnavailable: async () => {}};
    const appIntents = {isAvailable: () => true, useAppIntents(handler) {React.useEffect(() => {void handler([{id: 'mounted-1', name: 'saveURL', params: {url: 'https://example.com'}, createdAt: 1}], null);}, []);}};
    await withRenderedElement(React.createElement(React.StrictMode, null, React.createElement(SaveURLHost, {controller, router, owner, ready: true, appIntents, t: key => key})), async container => {
      await tick(); assert.ok(container.querySelector('[data-testid="system-save-claim"]'));
      await React.act(async () => container.querySelector('[data-testid="system-save-claim"]').click());
      await tick(); await tick();
      assert.equal(saved, 1); assert.equal(journal.items[0].status, 'complete');
    });
    controller.dispose();
  });
});

test('cold Share links appear once in a scrollable batch after sign-in and only failures remain after confirmation', async () => {
  await withNativeHost(async host => {
    const owner = {userId: 'u', origin: 'https://api.example', generation: 'g'};
    let holdNextRead, releaseRetry;
    const journal = {items: [
      {id: 'cold-1', url: 'https://example.com/titled', source: 'share', status: 'pending', owner: null},
      {id: 'duplicate', url: 'https://example.com/titled', title: 'Shared title', source: 'share', status: 'pending', owner: null},
      {id: 'cold-2', url: 'https://example.com/untitled', source: 'share', status: 'pending', owner: null},
      {id: 'cold-3', url: 'https://example.com/also-untitled', source: 'share', status: 'pending', owner: null},
    ], async read() {
      if (holdNextRead) {
        holdNextRead = false;
        await new Promise(resolve => {releaseRetry = resolve;});
      }
      return structuredClone(this.items);
    }, async write(items) {this.items = structuredClone(items);}};
    let currentOwner = null, setReady, finishFirst, failSecond = true;
    const saved = [];
    const controller = new SaveURLController({journal, currentOwner: () => currentOwner, ready: () => Boolean(currentOwner), removeInvocation: async () => {}, save: async (url, title) => {
      saved.push([url, title]);
      if (title) return new Promise(resolve => {finishFirst = resolve;});
      if (failSecond) throw new Error('offline');
    }});
    const ui = {
      SourceText: ({children, testID}) => React.createElement('div', {'data-testid': testID}, children),
      SourceButton: ({label, onPress, testID, disabled}) => React.createElement('button', {'data-testid': testID, onClick: onPress, disabled}, label),
      SourceDialog: ({visible, children, actions, title, testID}) => visible ? React.createElement('section', {'data-testid': testID}, title, children, actions) : null,
    };
    const {SaveURLHost} = await loadComponent('../../src/system-actions/SaveURLHost.tsx', {
      react: React, 'react-native': {...host.native, Platform: {OS: 'ios'}},
      '../components/SourceUI': ui, '../theme': {mobileColors: {text: '#111', mutedText: '#555'}, mobileTypography: {body: {}, metadata: {}}},
    });
    const router = {subscribe: () => () => {}, getSnapshot: () => null, receive: async () => {}, discardUnavailable: async () => {}};
    function Gate() {
      const [ready, updateReady] = React.useState(false);
      setReady = updateReady;
      return React.createElement(React.Fragment, null,
        React.createElement('button', {'data-testid': 'login-ready', onClick: () => {currentOwner = owner; updateReady(true);}}, 'login'),
        React.createElement(SaveURLHost, {controller, router, owner: ready ? owner : null, ready, accountLabel: 'Reader account', t: (key, args) => args?.account ?? (args?.current ? `${args.current}/${args.count}` : `${key}${args?.count ?? ''}`)}));
    }
    const {withRenderedElement} = await import('../reader/parity-host.mjs');
    await withRenderedElement(React.createElement(Gate), async container => {
      await tick();
      assert.equal(container.querySelector('[data-testid="system-save-review"]'), null);
      assert.equal(saved.length, 0); assert.equal(journal.items[0].status, 'pending');
      await React.act(async () => container.querySelector('[data-testid="login-ready"]').click());
      await tick(); assert.ok(container.querySelector('[data-testid="system-save-review"]'));
      assert.match(container.textContent, /Reader account/);
      const list = container.querySelector('[data-testid="share-save-list"]');
      assert.ok(list);
      assert.match(list.textContent, /Shared title.*https:\/\/example\.com\/untitled/);
      assert.doesNotMatch(list.textContent, /example\.com\/titled/);
      assert.equal(saved.length, 0);
      await React.act(async () => container.querySelector('[data-testid="system-save-claim"]').click());
      assert.equal(saved.length, 1);
      assert.equal(container.querySelector('[data-testid="system-save-discard"]').disabled, true);
      await React.act(async () => {finishFirst(); await tick();});
      const failedList = container.querySelector('[data-testid="share-save-list"]');
      assert.doesNotMatch(failedList.textContent, /Shared title/);
      assert.match(failedList.textContent, /example\.com\/untitled/);
      failSecond = false;
      holdNextRead = true;
      await React.act(async () => {container.querySelector('[data-testid="system-save-retry"]').click(); await tick();});
      assert.doesNotMatch(container.textContent, /2\/2/, 'old failures must not count toward the retry');
      await React.act(async () => {releaseRetry(); await tick();});
      assert.equal(container.querySelector('[data-testid="system-save-review"]'), null);
      assert.deepEqual(saved, [
        ['https://example.com/titled', 'Shared title'],
        ['https://example.com/untitled', undefined],
        ['https://example.com/also-untitled', undefined],
        ['https://example.com/untitled', undefined],
        ['https://example.com/also-untitled', undefined],
      ]);

      journal.items.push(
        {id: 'recovered-1', url: 'https://example.com/recovered-1', title: 'Previously confirmed', source: 'share', status: 'processing', owner},
        {id: 'recovered-2', url: 'https://example.com/recovered-2', source: 'share', status: 'pending', owner},
      );
      await React.act(async () => {void controller.receive([]); await tick();});
      assert.match(container.textContent, /system_save_share_remaining2/);
      assert.equal(container.querySelector('[data-testid="system-save-discard"]').disabled, true);
      await React.act(async () => {finishFirst(); await tick();});
      assert.equal(container.querySelector('[data-testid="system-save-review"]'), null);
    });
    controller.dispose();
  });
});

test('Unsupported-platform stale system route presents unavailable recovery and can be discarded', async () => {
  await withNativeHost(async host => {
    let discarded = 0;
    const emptyReceipts = [];
    const controller = {subscribe: () => () => {}, getSnapshot: () => emptyReceipts, activate() {}, receive: async () => {}, dispose() {}};
    const issue = {id: 'stale-system-entry', status: 'unavailable'};
    const router = {subscribe: () => () => {}, getSnapshot: () => issue, receive: async () => {}, discardUnavailable: async id => {assert.equal(id, 'stale-system-entry'); discarded++;}};
    const ui = {
      SourceText: ({children, testID}) => React.createElement('div', {'data-testid': testID}, children),
      SourceButton: ({label, onPress, testID}) => React.createElement('button', {'data-testid': testID, onClick: onPress}, label),
      SourceDialog: ({visible, children, title, testID}) => visible ? React.createElement('section', {'data-testid': testID}, title, children) : null,
    };
    const {SaveURLHost} = await loadComponent('../../src/system-actions/SaveURLHost.tsx', {
      react: React, 'react-native': {...host.native, Platform: {OS: 'android'}},
      '../components/SourceUI': ui, '../theme': {mobileColors: {text: '#111', mutedText: '#555'}, mobileTypography: {body: {}, metadata: {}}},
    });
    const {withRenderedElement} = await import('../reader/parity-host.mjs');
    await withRenderedElement(React.createElement(SaveURLHost, {controller, router, owner: null, ready: false, t: key => key}), async container => {
      assert.ok(container.querySelector('[data-testid="system-entry-unavailable"]'));
      await React.act(async () => container.querySelector('[data-testid="system-entry-discard"]').click());
      assert.equal(discarded, 1);
    });
  });
});
