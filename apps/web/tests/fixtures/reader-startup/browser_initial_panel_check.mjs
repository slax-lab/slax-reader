// Check which side panel the real reader opens by itself, against the opt-in reader-startup layer.
// Usage: node browser_initial_panel_check.mjs [baseUrl] [chromiumExecutable]
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const BASE = process.argv[2] || 'http://127.0.0.1:3218'
const executablePath = process.argv[3]
const TOKEN = 'eyJhbGciOiJub25lIn0.eyJpZCI6MX0.synthetic'

const cases = [
  { name: 'owner YouTube with notes', uuid: 'reader-youtube-marked', owner: true, expect: 'comment' },
  { name: 'subscribed owner YouTube without notes', uuid: 'reader-youtube', owner: true, expect: 'ai' },
  { name: 'visitor YouTube without notes or outline', uuid: 'reader-youtube', owner: false, expect: null, clickTranscript: true },
  { name: 'owner article with notes', uuid: 'reader-marked', owner: true, expect: 'comment' }
]

const browser = await chromium.launch({ headless: true, executablePath })
let failed = 0
for (const c of cases) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const cookies = [{ name: 'reader_profile_mode', value: 'active', url: BASE }, { name: 'reader_profile_delay', value: '0', url: BASE }]
  if (c.owner) cookies.push({ name: 'slax_reader_test', value: TOKEN, url: BASE })
  await ctx.addCookies(cookies)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto(`${BASE}/b/${c.uuid}`)
  await page.waitForFunction(() => document.documentElement.dataset.readerMounted === 'true', null, { timeout: 60000 })
  // The decision runs after initial tasks; 6 s also covers the 5 s fallback.
  await page.waitForTimeout(6500)
  const state = await page.evaluate(() => ({
    active: document.querySelector('.side-panel')?.getAttribute('data-active-tab') || null,
    tabs: [...document.querySelectorAll('button[data-snapshot-panel]')].map(b => b.dataset.snapshotPanel)
  }))
  const result = { case: c.name, expected: c.expect, active: state.active, tabs: [...new Set(state.tabs)] }
  let pass = state.active === c.expect
  if (c.clickTranscript) {
    await page.locator('button[data-snapshot-panel="transcript"]').first().click()
    await page.waitForTimeout(500)
    result.afterTranscriptClick = await page.evaluate(() => document.querySelector('.side-panel')?.getAttribute('data-active-tab') || null)
    pass &&= result.afterTranscriptClick === 'transcript'
  }
  result.pass = pass
  if (errors.length) result.pageErrors = errors.slice(0, 3)
  if (!pass) failed++
  console.log(JSON.stringify(result))
  await ctx.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
