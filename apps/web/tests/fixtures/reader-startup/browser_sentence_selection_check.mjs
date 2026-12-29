// Run against the opt-in reader-startup Nuxt layer (see README).
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium, webkit } = createRequire(import.meta.url)('playwright-core')
const base = process.argv[2] || 'http://127.0.0.1:3218'
const original = '.article-body:visible .html-text:not(.bookmark-translation-body) p'
const source = '.article-body:visible .translation-source'
const translated = '.article-body:visible [data-translation-text]'
const first = 'The river passes through the old town.'
const chinese = '河水穿过古镇。'

async function check(engine) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1380, height: 910 }, locale: 'en-US' })
    page.setDefaultTimeout(10000)
    await page.goto(`${base}/reader-fixture?case=bilingual`, { waitUntil: 'domcontentloaded', timeout: 60000 })
    const trigger = page.locator('.translation-trigger:not(.is-locked)')
    await trigger.waitFor({ timeout: 45000 })
    const preview = page.locator('.slax-sentence-preview > div')
    const menus = page.locator('.article-selection-popover:visible')
    const choose = async language => {
      await trigger.click()
      const options = page.locator('.translation-modes button')
      await (language ? options.filter({ hasText: language }) : options.last()).click()
      await page.mouse.move(1, 1)
      await page.locator(language === '简体中文' ? translated : language ? source : original).first().waitFor()
    }
    const results = []
    async function press(selector) {
      const row = page.locator(selector).first()
      await row.hover({ position: { x: 35, y: 12 } })
      await page.keyboard.down('Alt')
      const boxes = await preview.count()
      await page.mouse.down()
      await page.mouse.up()
      await page.keyboard.up('Alt')
      const text = await page.evaluate(() => window.getSelection().toString())
      if (text) await menus.first().waitFor()
      results.push([boxes > 0, text, await menus.count()])
      if (selector === translated && text) assert.deepEqual(await menus.locator('button').allTextContents(), ['Copy', 'Chat'])
      await page.mouse.click(2, 2)
      await menus.first().waitFor({ state: 'hidden' })
    }
    await press(original)
    await choose('简体中文')
    await press(source)
    await press(translated)
    await choose('English')
    await press(source)
    await choose(null)
    await press(original)
    console.log(engine.name(), results)
    assert.deepEqual(results, [first, first, chinese, first, first].map(text => [true, text, 1]))

    await choose('简体中文')
    const second = 'Three boats are waiting near the bridge.'
    const actions = () => menus.locator('button').allTextContents()
    const select = async (from, to = from) => {
      const point = { position: { x: 35, y: 12 } }
      await page.locator(source).nth(from).hover(point)
      await page.keyboard.down('Alt')
      await page.mouse.down()
      if (from !== to) await page.locator(source).nth(to).hover(point)
      await page.mouse.up()
      await page.keyboard.up('Alt')
      await menus.waitFor()
      return page.evaluate(() => window.getSelection().toString())
    }

    // Capture the clipboard boundary without modifying the developer's clipboard.
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', { value: async text => { window.copied = text } })
    })
    // Engines differ on blank lines between paragraphs. Both actions must preserve the native range verbatim.
    const mixed = await select(0, 1)
    assert.equal(mixed.replace('\n\n', '\n'), `${first} We walk along the bank.\n${chinese}我们沿岸散步。\n${second}`)
    assert.deepEqual(await actions(), ['Copy', 'Chat'])
    await menus.getByText('Copy', { exact: true }).click()
    assert.equal(await page.evaluate(() => window.copied), mixed)
    assert.equal(await select(1, 0), mixed)
    await menus.getByText('Chat', { exact: true }).click()
    assert.equal(await page.locator('.chat-composer-quote-text').textContent(), mixed)

    for (const theme of ['Dark', 'E-ink', 'Light']) {
      await page.locator('.theme-btn').filter({ hasText: theme }).evaluate(button => button.click())
      await page.waitForFunction(key => document.documentElement.dataset.slaxTheme === key, theme.toLowerCase().replace('-', ''))
      await page.locator(translated).first().hover({ position: { x: 35, y: 12 } })
      await page.keyboard.down('Alt')
      const style = await preview.first().evaluate(box => {
        const css = getComputedStyle(box)
        return [css.outlineStyle, css.backgroundColor]
      })
      assert.equal(style[0], 'dashed')
      assert.equal(style[1] === 'rgba(0, 0, 0, 0)', theme === 'E-ink')
      await page.keyboard.up('Alt')
      assert.equal(await preview.count(), 0)
    }

    const saved = []
    page.on('request', request => {
      if (new URL(request.url()).pathname === '/v1/mark/create') saved.push(request.postDataJSON().approx_source.exact)
    })
    assert.equal(await select(0), first)
    assert.deepEqual(await actions(), ['Copy', 'Highlight', 'Comment', 'Chat'])
    await menus.getByText('Highlight', { exact: true }).click()
    await page.locator('[data-translation-mark]').first().waitFor()
    assert.equal(await select(0), first)
    assert.deepEqual(await actions(), ['Copy', 'Clear', 'Comment', 'Chat'])
    await page.mouse.click(2, 2)
    assert.equal(await select(1), second)
    await menus.getByText('Comment', { exact: true }).click()
    const input = page.locator('.comment-composer-textarea')
    await input.fill('Bilingual note')
    await input.press('Enter')
    await page.getByText('Bilingual note', { exact: true }).first().waitFor()
    await choose(null)
    assert.deepEqual(saved, [first, second])
    assert.deepEqual(await page.locator('.article-body:visible slax-mark').allTextContents(), [first, second])
    console.log(engine.name(), 'continuous ranges, menu actions, themes and original marks passed')
  } finally {
    await browser.close()
  }
}

for (const engine of [chromium, webkit]) await check(engine)
