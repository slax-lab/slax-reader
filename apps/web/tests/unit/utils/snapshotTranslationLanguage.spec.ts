import { detectSnapshotTranslationSourceLanguage, isAlreadyInTranslationLanguage } from '~/utils/snapshotTranslationLanguage'

import { snapshotTranslationSource } from '@slax-reader/contracts/bookmark-translation'
import { describe, expect, it } from 'vitest'

function shouldSkip(html: string, target: string) {
  const root = document.createElement('div')
  root.innerHTML = html
  const unit = snapshotTranslationSource(root.querySelector('p')!)!
  const hints = Array.from(root.querySelectorAll('[lang]'), node => node.getAttribute('lang')!)
  return isAlreadyInTranslationLanguage(unit.source, hints, new Intl.Locale(target))
}

describe('snapshot translation language detection', () => {
  it.each([
    ['English prose with a technical name', 'The reader can search across the web, Google Workspace, and any integrations to finish a task.', [], 'en'],
    ['English with protected code', 'The reader can open the same saved article on another device. ⟦C1⟧', ['en-US'], 'en'],
    ['Japanese prose', 'このゲームでは、ゴブリンを相手に連続技を練習できます。攻略については別のページを見てください。', ['ja'], 'ja'],
    ['a French paragraph', 'Les lecteurs peuvent retrouver cet article dans leur bibliothèque et continuer à le lire sur leur téléphone.', ['fr'], undefined],
    ['a Chinese paragraph', '这篇文章讲解如何保存网页并在有需要的时候重新打开。读者还可以查看文章的最新内容。', [], undefined],
    ['conflicting source hints', 'Readers can check the saved article and open it again at any time.', ['fr'], undefined],
    ['an uncertain short title', 'QX7', [], undefined],
  ] as const)('scopes the specialized prompt for %s', (_, source, hints, expected) => {
    expect(detectSnapshotTranslationSourceLanguage(source, hints)).toBe(expected)
  })

  it.each([
    ['already English with rich text', '<p>The <strong>reader</strong> can find the saved article and open it again at any time. <code>bonjour()</code></p>', 'en', true],
    ['short heading', '<p>Arrays</p>', 'en', false],
    ['a visible language hint', '<p>Readers can check <span lang="fr">the saved article</span> and open it again at any time.</p>', 'en', false],
    ['a quoted Spanish phrase', '<p>Once I got back to the city, I overheard a group of friends saying “No pasa nada,” before they went home.</p>', 'en', false],
    ['an unmarked Spanish phrase in the middle', '<p>After my friend said no pasa nada we kept walking toward the station.</p>', 'en', false],
    ['a two-word Spanish phrase in the middle', '<p>The shop owner said muchas gracias and then handed the receipt back to me.</p>', 'en', false],
    ['a Spanish well-wish in the middle', '<p>The waiter said buen provecho while handing the dinner menu to the new customers.</p>', 'en', false],
    ['a Spanish reassurance with overlapping evidence', '<p>We looked up the words no hay problema before making the next phone call.</p>', 'en', false],
    ['an unquoted por favor in the middle', '<p>I heard him say por favor while we were waiting for the train to arrive.</p>', 'en', false],
    ['an unquoted por favor at the end', '<p>The waiter handed us the menus and softly said por favor.</p>', 'en', false],
    ['por favor in a short sentence in English prose', '<p>She said por favor. We had already waited more than an hour.</p>', 'en', false],
    ['title-cased Por Favor at the end', '<p>The waiter handed us the menus and softly said Por Favor.</p>', 'en', false],
    ['uppercase POR FAVOR at the end', '<p>The waiter handed us the menus and softly said POR FAVOR.</p>', 'en', false],
    ['an unquoted Por favor at the start', '<p>Por favor is what the waiter said when we reached the table.</p>', 'en', false],
    ['an unquoted Por favor with an initial capital', '<p>She said Por favor before continuing with the rest of the formal announcement.</p>', 'en', false],
    ['an unquoted como estas in the middle', '<p>The writer asked como estas when we arrived and then showed us to the reading room.</p>', 'en', false],
    ['the English phrase a favor', '<p>I heard him ask for a favor while we were waiting for the train to arrive.</p>', 'en', true],
    ['the English phrase a favor at the end', '<p>The waiter handed us the menus and kindly asked for a favor.</p>', 'en', true],
    ['the English phrase a favor in a short sentence', '<p>Ask for a favor. We had already waited more than an hour.</p>', 'en', true],
    ['uppercase A FAVOR at the end in English', '<p>The waiter handed us the menus and kindly asked for A FAVOR.</p>', 'en', true],
    ['ordinary English ending with a capitalized place name', '<p>The waiter handed us the menus and mentioned New York.</p>', 'en', true],
    ['the English phrase a favor at the start', '<p>A favor from our neighbors helped us move into our house sooner.</p>', 'en', true],
    ['the English phrase do me a favor', '<p>Please do me a favor and let the staff know that we have already arrived.</p>', 'en', true],
    ['ordinary English with a Spanish place name', '<p>After visiting Los Angeles we met the project team in San Francisco.</p>', 'en', true],
    ['ordinary English with short words', '<p>When she said much appreciated the rest of us walked back to the station without further discussion.</p>', 'en', true],
    ['ordinary English with database terms', '<p>When validated translations exceed the cache row capacity or a cache write fails.</p>', 'en', true],
    ['ordinary English with cache reuse', '<p>Detect confidently same-language prose before model batching while preserving cache reuse, coverage, and bounded retries.</p>', 'en', true],
    ['ordinary English with a product term', '<p>The change requester exercised the clickable reader and retry demos during design.</p>', 'en', true],
    ['an unmarked French phrase in the middle', '<p>When my friend said je ne sais pas we stayed near the station and waited for the next train.</p>', 'en', false],
    [
      'an unmarked Spanish sentence tail',
      '<p>If a person knocks over some crates in your shop and you want to reassure them that it’s not a problem, you’d say no pasa nada.</p>',
      'en',
      false
    ],
    [
      'an unmarked French sentence tail',
      '<p>I arrived at the airport and after the required salutations said, Tu prends les credits carte? I meant to ask whether they take credit cards.</p>',
      'en',
      false
    ],
    [
      'an unreliable italic phrase in parentheses',
      '<p>Here is an example of Spanish that the writer translated into English: I saw you (<em>Tararí que te vi</em>).</p>',
      'en',
      false
    ],
    [
      'curly single quotes around an apostrophe',
      '<p>I could not hear my friend until she told me ‘je n’avais pas le choix’ when we talked about the problem yesterday.</p>',
      'en',
      false
    ],
    [
      'straight single quotes around an apostrophe',
      "<p>I could not hear my friend until she told me 'je n'avais pas le choix' when we talked about the problem yesterday.</p>",
      'en',
      false
    ],
    ['Chinese with a short Spanish phrase', '<p>读者可以打开保存的文章，听到朋友说“no pasa nada”之后，继续阅读。</p>', 'zh', false],
    ['a short Japanese heading', '<p>then() の非同期性</p>', 'zh', false],
    ['simplified Chinese', '<p>这篇文章讲解如何保存网页并在有需要的时候重新打开。读者还可以查看文章的最新内容。</p>', 'zh', true],
    ['traditional Chinese', '<p>這篇文章講解如何儲存網頁並在有需要的時候重新開啟。讀者還可以檢視文章的最新內容。</p>', 'zh-TW', true],
    ['traditional to simplified', '<p>這篇文章講解如何儲存網頁並在有需要的時候重新開啟。讀者還可以檢視文章的最新內容。</p>', 'zh', false],
    ['Chinese in a non-Han target script', '<p>这篇文章讲解如何保存网页并在有需要的时候重新打开。读者还可以查看文章的最新内容。</p>', 'zh-Latn', false],
    ['simplified to traditional', '<p>这篇文章讲解如何保存网页并在有需要的时候重新打开。读者还可以查看文章的最新内容。</p>', 'zh-TW', false],
    ['Chinese mixed with English', '<p>这篇文章讲解如何保存网页并在有需要的时候重新打开。 Open the saved article on your phone and read through each paragraph.</p>', 'zh', false]
  ] as const)('handles %s', (_, html, target, expected) => {
    expect(shouldSkip(html, target)).toBe(expected)
  })
})
