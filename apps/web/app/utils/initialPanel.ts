import type { SnapshotPanelId } from '~/components/Snapshot/panels'

export interface InitialPanelFacts {
  hasMarks: boolean
  isOwner: boolean
  isPro: boolean
  hasOutline: boolean
}

// The panel a reader page opens by itself: the reader's notes first, then AI when it opens without a paywall.
// Transcript and Chat open only on request, for every bookmark type.
export function pickInitialPanel({ hasMarks, isOwner, isPro, hasOutline }: InitialPanelFacts): Extract<SnapshotPanelId, 'comment' | 'ai'> | null {
  if (hasMarks) return 'comment'
  if ((isOwner && isPro) || hasOutline) return 'ai'
  return null
}
