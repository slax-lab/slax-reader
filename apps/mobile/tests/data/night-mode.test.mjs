import assert from 'node:assert/strict'
import test from 'node:test'
import {PreferenceStore, readMobileAppearancePreference, writeMobileAppearancePreference} from '../../src/data/preferences.ts'
import {resolveMobileNightMode} from '../../src/theme/index.ts'

test('appearance defaults to Follow System and explicit choices persist across store owners', async () => {
  let stored = {revision: 0, values: {user_language: 'zh'}}
  const storage = {
    async read() { return stored },
    async compareAndSwap(revision, values) {
      if (revision !== stored.revision) return false
      stored = {revision: revision + 1, values}
      return true
    },
  }

  const first = new PreferenceStore(storage)
  assert.equal(readMobileAppearancePreference(await first.read()), 'system')
  await first.update(values => writeMobileAppearancePreference(values, 'dark'))

  const reopened = new PreferenceStore(storage)
  assert.equal(readMobileAppearancePreference(await reopened.read()), 'dark')
  await reopened.update(values => writeMobileAppearancePreference(values, 'light'))
  assert.equal(readMobileAppearancePreference(await first.read()), 'light')
  await first.update(values => writeMobileAppearancePreference(values, 'system'))
  assert.deepEqual(await reopened.read(), {user_language: 'zh'})
  assert.equal(readMobileAppearancePreference({mobile_appearance: 'unknown'}), 'system')
})

test('only Follow System tracks changes in the native appearance', () => {
  assert.equal(resolveMobileNightMode('system', 'light'), false)
  assert.equal(resolveMobileNightMode('system', 'dark'), true)
  assert.equal(resolveMobileNightMode('system', null), false)
  assert.equal(resolveMobileNightMode('light', 'dark'), false)
  assert.equal(resolveMobileNightMode('dark', 'light'), true)
})
