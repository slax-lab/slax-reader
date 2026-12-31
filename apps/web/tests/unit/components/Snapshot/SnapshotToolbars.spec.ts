import { nextTick } from 'vue'

import AppIcon from '~~/app/components/AppIcon.vue'
import SnapshotDetailLayout from '~~/app/components/Layouts/SnapshotDetailLayout.vue'
import SnapshotSidePanel from '~~/app/components/Layouts/SnapshotSidePanel.vue'
import SnapshotBottomToolbar from '~~/app/components/Snapshot/SnapshotBottomToolbar.vue'
import SnapshotMoreMenu from '~~/app/components/Snapshot/SnapshotMoreMenu.vue'
import SnapshotRightEdgeToolbar from '~~/app/components/Snapshot/SnapshotRightEdgeToolbar.vue'

import { mountWithApp } from '~~/tests/setup/mount'
import { afterEach, describe, expect, it } from 'vitest'

const originalWidth = window.innerWidth

afterEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
})

describe('Snapshot icon-backed controls', () => {
  it('keeps the chat slot mounted and restores both widths across viewport changes', async () => {
    const resize = (value: number) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value })
      window.dispatchEvent(new Event('resize'))
    }
    resize(1440)
    const wrapper = mountWithApp(SnapshotSidePanel, { props: { activeTab: 'chat' }, slots: { chat: '<textarea />' } })
    const reader = mountWithApp(SnapshotDetailLayout)
    const layout = reader.vm
    layout.panelOpen = true
    const width = () => parseFloat((wrapper.get('aside').element as HTMLElement).style.width)
    const draft = wrapper.get('textarea').element
    const mode = () => wrapper.get('button.side-panel-mode')
    const drag = async (x: number, end = 'pointerup') => {
      await wrapper.get('.side-panel-resize').trigger('pointerdown', { button: 0 })
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: x }))
      if (end) window.dispatchEvent(new PointerEvent(end))
      await nextTick()
    }
    expect(width()).toBe(440)
    await drag(940)
    await mode().trigger('click')
    expect(wrapper.get('aside').classes()).toContain('is-overlay')
    expect(width()).toBe(500)
    expect(layout.pushAmount).toBe(0)
    await drag(0)
    expect(width()).toBe(1376)
    await mode().trigger('click')
    expect(width()).toBe(500)
    expect(layout.pushAmount).toBe(500)
    await mode().trigger('click')
    resize(1024)
    await nextTick()
    expect(width()).toBe(960)
    await drag(420, 'pointercancel')
    expect(width()).toBe(960)
    await drag(420, '')
    expect(wrapper.emitted('update:activeTab')).toBeUndefined()
    resize(768)
    await nextTick()
    expect(wrapper.find('.side-panel-mode').exists()).toBe(false)
    expect(document.body.style.cursor).not.toBe('col-resize')
    resize(1440)
    await nextTick()
    expect(width()).toBe(1376)
    expect(wrapper.get('textarea').element).toBe(draft)
    expect(wrapper.emitted('update:activeTab')).toEqual([[null]])
    await mode().trigger('click')
    await drag(1000)
    layout.panelOpen = false
    reader.unmount()
    wrapper.unmount()
  })

  it('renders panel registry icons and keeps translated labels/order', () => {
    const wrapper = mountWithApp(SnapshotSidePanel, { props: { activeTab: null } })
    const buttons = wrapper.findAll('.side-panel-tab')

    expect(buttons).toHaveLength(4)
    expect(buttons.map(button => button.attributes('title'))).toEqual(['Analysis', 'Transcript', 'Chat', 'Comment'])
    expect(buttons.map(button => button.attributes('aria-label'))).toEqual(['Analysis', 'Transcript', 'Chat', 'Comment'])
    expect(wrapper.findAll('.tab-icon')).toHaveLength(4)
    expect(wrapper.findAllComponents(AppIcon).map(icon => icon.props('name'))).toEqual([
      'snapshot.collapse',
      'snapshot.ai',
      'snapshot.transcript',
      'snapshot.chat',
      'snapshot.comment'
    ])
  })

  it('keeps desktop edge active state and toggles the active panel', async () => {
    const wrapper = mountWithApp(SnapshotRightEdgeToolbar, { props: { modelValue: 'chat' } })
    const buttons = wrapper.findAll('.edge-btn')

    expect(buttons).toHaveLength(4)
    expect(buttons[2]!.classes()).toContain('active')
    await buttons[2]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null])
    await buttons[0]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['ai'])
  })

  it('renders page action icons from the registry', async () => {
    const wrapper = mountWithApp(SnapshotMoreMenu, {
      props: {
        actions: [{ id: 'edit-title', label: 'Edit title', icon: 'snapshot.edit-title' }]
      }
    })

    await wrapper.get('.more-btn').trigger('click')
    expect(wrapper.findComponent(AppIcon).props('name')).toBe('snapshot.more')
    expect(wrapper.findAllComponents(AppIcon).map(icon => icon.props('name'))).toEqual(['snapshot.more', 'snapshot.edit-title'])
  })

  it('renders action icons on desktop and aggregates panels on narrow mobile', async () => {
    const actions = [{ id: 'top', icon: 'snapshot.back-to-top' as const, label: 'Back to top' }]
    const desktop = mountWithApp(SnapshotBottomToolbar, { props: { actions, activePanel: null } })
    expect(desktop.findAll('.toolbar-btn')).toHaveLength(1)
    expect(desktop.find('.btn-icon').exists()).toBe(true)
    expect(desktop.findComponent(AppIcon).props('name')).toBe('snapshot.back-to-top')

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 600 })
    const mobile = mountWithApp(SnapshotBottomToolbar, { props: { actions, activePanel: 'comment' } })
    await mobile.vm.$nextTick()
    expect(mobile.findAll('.toolbar-btn')).toHaveLength(5)
    expect(mobile.find('.btn-label').exists()).toBe(false)
    expect(mobile.findAll('.btn-icon')).toHaveLength(5)
    expect(mobile.findAll('.toolbar-btn')[4]!.classes()).toContain('active')
  })
})


describe('Snapshot panel entry feedback', () => {
  it('keeps the expanded tab usable and labelled while its module is pending', async () => {
    const wrapper = mountWithApp(SnapshotSidePanel, { props: { activeTab: 'ai', loadingPanel: 'ai' } })
    const button = wrapper.get('[data-snapshot-panel="ai"]')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.attributes('aria-label')).toBe('Analysis')
    expect(button.find('.snapshot-panel-icon').classes()).toContain('is-loading')
    await button.trigger('click')
    expect(wrapper.emitted('update:activeTab')?.at(-1)).toEqual([null])
    await wrapper.setProps({ loadingPanel: null })
    expect(button.attributes('aria-busy')).toBe('false')
    expect(button.find('.snapshot-panel-icon').classes()).not.toContain('is-loading')
    wrapper.unmount()
  })

  it('renders an early-startup-ready marker and loading status at the outer entry', () => {
    const wrapper = mountWithApp(SnapshotRightEdgeToolbar, { props: { modelValue: null, loadingPanel: 'chat' } })
    const button = wrapper.get('[data-snapshot-panel="chat"]')
    expect(button.attributes('aria-label')).toBe('Chat')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.find('.panel-icon-ring').attributes('aria-hidden')).toBe('true')
    expect(wrapper.get('[data-snapshot-panel="ai"]').attributes('aria-busy')).toBe('false')
    wrapper.unmount()
  })

  it('uses the same feedback on a narrow mobile panel entry', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 })
    const wrapper = mountWithApp(SnapshotBottomToolbar, { props: { actions: [], activePanel: null, loadingPanel: 'ai' } })
    const button = wrapper.get('[data-snapshot-panel="ai"]')
    expect(button.attributes('aria-label')).toBe('Analysis')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.find('.snapshot-panel-icon').attributes('style')).toContain('18px')
    await button.trigger('click')
    expect(wrapper.emitted('panel')?.at(-1)).toEqual(['ai'])
    wrapper.unmount()
  })
})
