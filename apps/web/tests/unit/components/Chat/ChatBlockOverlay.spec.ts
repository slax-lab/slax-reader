import ChatBlockOverlay from '~~/app/components/Chat/ChatBlockOverlay.vue'

import { mountWithApp } from '~~/tests/setup/mount'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('ChatBlockOverlay.vue', () => {
  beforeEach(() => {
    // jsdom has no modal dialog support
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    })
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    })
  })
  afterEach(() => vi.restoreAllMocks())

  const mount = () => mountWithApp(ChatBlockOverlay, { props: { html: '<table><tr><td>a</td></tr></table>', kind: 'table' }, attachTo: document.body })

  it('opens as a modal dialog showing the block markup', () => {
    const wrapper = mount()
    const dialog = wrapper.find('dialog')
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled()
    expect(dialog.attributes('open')).toBeDefined()
    expect(dialog.find('.chat-block-overlay-body table').exists()).toBe(true)
    expect(dialog.attributes('aria-label')).toBeTruthy()
  })

  it('emits close from the Close control and from a backdrop click', async () => {
    const wrapper = mount()
    await wrapper.find('.chat-block-overlay-close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    await wrapper.find('dialog').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('emits close when the dialog closes through Escape', () => {
    const wrapper = mount()
    wrapper.find('dialog').element.dispatchEvent(new Event('close'))
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
