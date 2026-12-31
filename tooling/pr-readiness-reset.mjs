// Readiness reset decision for pr-review-readiness-reset.yml. Kept here so the
// workflow stays a thin wrapper and the rule is tested.
import { sectionFingerprint } from './pr-visuals-format.mjs'

/**
 * Whether a pull_request_target event invalidates readiness. An edit only does
 * when it changes the Key visuals section; a title, base or other body edit
 * keeps the verified state, and the visual check re-evaluates the body anyway.
 */
export function resetNeeded({ action, oldBody, newBody, bodyChanged }) {
  if (action !== 'edited') return true
  if (!bodyChanged) return false
  return sectionFingerprint(oldBody) !== sectionFingerprint(newBody)
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { readFileSync } = await import('node:fs')
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
  const needed = resetNeeded({
    action: event.action,
    oldBody: event.changes?.body?.from,
    newBody: event.pull_request?.body,
    bodyChanged: event.changes?.body !== undefined,
  })
  process.stdout.write(needed ? 'true' : 'false')
}
