import test from 'node:test'
import assert from 'node:assert/strict'
import {PREFERENCE_KEYS, PreferenceStore} from '../../src/data/preferences.ts'
import {readReaderTextSize, writeReaderAppearance} from '../../src/reader/appearance.ts'

test('reader size persists and reset preserves unrelated settings', async () => {
  let snapshot = {revision: 0, values: {[PREFERENCE_KEYS.language]: 'zh', reader_typeface: 'serif'}}
  const storage = {
    read: async () => snapshot,
    compareAndSwap: async (revision, values) => {
      if (revision !== snapshot.revision) return false
      snapshot = {revision: revision + 1, values}
      return true
    },
  }
  const store = new PreferenceStore(storage)
  assert.equal(readReaderTextSize(await store.read()), 'standard')
  await store.update(values => writeReaderAppearance(values, {size: 'large'}))
  await store.update(values => writeReaderAppearance(values, {size: 'small'}))
  assert.equal(readReaderTextSize(await new PreferenceStore(storage).read()), 'small')
  await store.update(values => writeReaderAppearance(values, {size: 'standard'}))
  assert.deepEqual(await store.read(), {[PREFERENCE_KEYS.language]: 'zh', reader_typeface: 'serif'})
})
