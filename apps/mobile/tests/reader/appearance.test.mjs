import test from 'node:test'
import assert from 'node:assert/strict'
import {PREFERENCE_KEYS, PreferenceStore} from '../../src/data/preferences.ts'
import {readReaderTextSize, readReaderTypeface, writeReaderAppearance} from '../../src/reader/appearance.ts'

const readReaderAppearance = values => ({size: readReaderTextSize(values), typeface: readReaderTypeface(values)})

test('reader typography is persisted independently and reset preserves unrelated settings', async () => {
  let snapshot = {revision: 0, values: {[PREFERENCE_KEYS.language]: 'zh'}}
  const storage = {
    read: async () => snapshot,
    compareAndSwap: async (revision, values) => {
      if (revision !== snapshot.revision) return false
      snapshot = {revision: revision + 1, values}
      return true
    },
  }
  const store = new PreferenceStore(storage)
  assert.deepEqual(readReaderAppearance(await store.read()), {size: 'standard', typeface: 'original'})
  await store.update(values => writeReaderAppearance(values, {size: 'large', typeface: 'serif'}))
  await store.update(values => writeReaderAppearance(values, {size: 'small'}))
  assert.deepEqual(readReaderAppearance(await new PreferenceStore(storage).read()), {size: 'small', typeface: 'serif'})
  await store.update(values => writeReaderAppearance(values, {size: 'standard', typeface: 'original'}))
  assert.deepEqual(await store.read(), {[PREFERENCE_KEYS.language]: 'zh'})
})
