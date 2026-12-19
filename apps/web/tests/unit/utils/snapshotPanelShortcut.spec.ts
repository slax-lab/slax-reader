import { isSidePanelShortcut, releaseSidePanelFocus } from '~/utils/snapshotPanelShortcut'

import { afterEach, describe, expect, it } from 'vitest'

const mount = () => {
  document.body.innerHTML = '<aside class="side-panel"><textarea id="chat"></textarea></aside><input id="title"><div id="body"></div>'
  return { chat: document.getElementById('chat')!, title: document.getElementById('title')!, body: document.getElementById('body')! }
}

const press = (target: Element, init: KeyboardEventInit) => {
  let event!: KeyboardEvent
  target.addEventListener('keydown', e => { event = e }, { once: true })
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Z', shiftKey: true, bubbles: true, ...init }))
  return event
}

afterEach(() => { document.body.innerHTML = '' })

describe('utils/snapshotPanelShortcut', () => {
  it('toggles on macOS Control+Shift+Z from any field, including the chat box and the title editor', () => {
    const { chat, title, body } = mount()
    for (const el of [chat, title, body]) expect(isSidePanelShortcut(press(el, { ctrlKey: true }), true)).toBe(true)
  })

  it('leaves macOS Command+Shift+Z to native redo everywhere', () => {
    const { chat, title, body } = mount()
    for (const el of [chat, title, body]) expect(isSidePanelShortcut(press(el, { metaKey: true }), true)).toBe(false)
    expect(isSidePanelShortcut(press(chat, { metaKey: true, ctrlKey: true }), true)).toBe(false)
  })

  it('toggles on Windows/Linux from side-panel fields and non-editable content', () => {
    const { chat, body } = mount()
    expect(isSidePanelShortcut(press(chat, { ctrlKey: true }), false)).toBe(true)
    expect(isSidePanelShortcut(press(body, { ctrlKey: true }), false)).toBe(true)
  })

  it('keeps Windows/Linux redo in editable fields outside the side panel', () => {
    const { title } = mount()
    expect(isSidePanelShortcut(press(title, { ctrlKey: true }), false)).toBe(false)
  })

  it('ignores other keys and modifier combinations', () => {
    const { body } = mount()
    expect(isSidePanelShortcut(press(body, { ctrlKey: true, shiftKey: false }), true)).toBe(false)
    expect(isSidePanelShortcut(press(body, { ctrlKey: true, altKey: true }), false)).toBe(false)
    expect(isSidePanelShortcut(press(body, { ctrlKey: true, key: 'Y' }), false)).toBe(false)
  })

  it('moves focus out of the side panel only when focus is inside it', () => {
    const { chat, title } = mount()
    chat.focus()
    releaseSidePanelFocus()
    expect(document.activeElement).not.toBe(chat)
    title.focus()
    releaseSidePanelFocus()
    expect(document.activeElement).toBe(title)
  })
})
