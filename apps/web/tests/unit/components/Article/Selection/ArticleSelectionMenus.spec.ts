import { nextTick } from 'vue'

import ArticleSelectionMenus from '~~/app/components/Article/Selection/ArticleSelectionMenus.ce.vue'
import { mountWithApp } from '~~/tests/setup/mount'
import { describe, expect, it } from 'vitest'

describe('ArticleSelectionMenus sentence hint', () => {
  it('hides the hint when no key label is given', async () => {
    const wrapper = mountWithApp(ArticleSelectionMenus, { props: { allowAction: true } })
    await nextTick()
    expect(wrapper.find('.sentence-hint').exists()).toBe(false)
  })

  it('shows the key label as a status and emits hintDismiss once dismissed', async () => {
    const wrapper = mountWithApp(ArticleSelectionMenus, { props: { allowAction: true, sentenceHintKey: '⌥ Option' } })
    await nextTick()
    const hint = wrapper.find('.sentence-hint')
    expect(hint.attributes('role')).toBe('status')
    expect(hint.find('kbd').text()).toBe('⌥ Option')
    await wrapper.find('.sentence-hint-dismiss').trigger('click')
    expect(wrapper.emitted('hintDismiss')).toHaveLength(1)
    expect(wrapper.emitted('action')).toBeUndefined()
    expect(wrapper.find('.sentence-hint').exists()).toBe(false)
  })
})
