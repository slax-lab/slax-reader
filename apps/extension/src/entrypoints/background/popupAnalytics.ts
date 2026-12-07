import { eventLog } from '@/utils/analytics'

import { getPopupAccountStorageKey } from './popupNotifications'
import type { SessionService } from './sessionService'

const elements = {
  view: undefined,
  save: 'toolbar_popup_save_button',
  'open-bookmark': 'toolbar_popup_open_bookmark_button',
  'open-inbox': 'toolbar_popup_inbox_button',
  'open-notification': 'toolbar_popup_notification_row'
} as const

export async function trackPopupInteraction(
  message: { action?: unknown; accountKey?: unknown; occurredAt?: unknown },
  session: Pick<SessionService, 'hasSession' | 'getToken'>
): Promise<{ ok: boolean }> {
  const { action, accountKey, occurredAt } = message
  if (typeof action !== 'string' || !Object.hasOwn(elements, action) || typeof accountKey !== 'string'
    || typeof occurredAt !== 'number' || !Number.isFinite(occurredAt)) return { ok: false }

  if (!(await session.hasSession())) return { ok: false }
  const token = await session.getToken()
  if (!token || (await getPopupAccountStorageKey(token)) !== accountKey) return { ok: false }

  const elementId = elements[action as keyof typeof elements]
  await eventLog({
    event_name: elementId ? 'element_clicked' : 'screen_viewed',
    occurred_at: new Date(occurredAt).toISOString(),
    properties: { screen_name: 'toolbar_popup', ...(elementId ? { element_id: elementId } : {}) }
  }, token)
  return { ok: true }
}
