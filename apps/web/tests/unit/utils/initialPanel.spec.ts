import { pickInitialPanel } from '~/utils/initialPanel'

import { describe, expect, it } from 'vitest'

const none = { hasMarks: false, isOwner: false, isPro: false, hasOutline: false }

describe('pickInitialPanel', () => {
  it('opens Comments when the bookmark has notes, before AI', () => {
    expect(pickInitialPanel({ ...none, hasMarks: true, isOwner: true, isPro: true, hasOutline: true })).toBe('comment')
  })

  it('opens AI for a subscribed owner without notes', () => {
    expect(pickInitialPanel({ ...none, isOwner: true, isPro: true })).toBe('ai')
  })

  it('opens AI when an outline exists, for a visitor or an unsubscribed owner', () => {
    expect(pickInitialPanel({ ...none, hasOutline: true })).toBe('ai')
    expect(pickInitialPanel({ ...none, isOwner: true, hasOutline: true })).toBe('ai')
  })

  it('opens nothing without notes or outline unless the owner is subscribed', () => {
    expect(pickInitialPanel(none)).toBeNull()
    // An unconfirmed subscription counts as inactive.
    expect(pickInitialPanel({ ...none, isOwner: true })).toBeNull()
    expect(pickInitialPanel({ ...none, isPro: true })).toBeNull()
  })

  it('never returns Transcript or Chat', () => {
    const flags = [false, true]
    for (const hasMarks of flags) for (const isOwner of flags) for (const isPro of flags) for (const hasOutline of flags) {
      expect([null, 'comment', 'ai']).toContain(pickInitialPanel({ hasMarks, isOwner, isPro, hasOutline }))
    }
  })
})
