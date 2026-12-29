import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const states = ['hit', 'miss', 'rejected', 'bypass', 'unknown']
const candidates = ['text', 'image', 'other']
const phases = ['ttfb_ms', 'discovery_ms', 'download_ms', 'render_ms']
const dimensions = ['build', 'cohort', 'device', 'browser', 'region']
const count = rows => rows.reduce((sum, row) => sum + row.weight, 0)
const ratio = (a, b) => b ? a / b : null
const hasLcp = row => Number.isFinite(row.lcp_ms)
const isSlow = row => row.lcp_ms > 2500
const duration = value => Number.isInteger(value) && value >= 0 && value <= 600_000

function metrics(rows, field) {
  const sorted = rows.filter(row => Number.isFinite(row[field])).sort((a, b) => a[field] - b[field])
  const denominator = count(sorted)
  const quantile = fraction => {
    let soFar = 0
    for (const row of sorted) {
      soFar += row.weight
      if (soFar >= denominator * fraction) return row[field]
    }
    return null
  }
  return {
    count: denominator,
    rows: sorted.length,
    mean: ratio(sorted.reduce((sum, row) => sum + row[field] * row.weight, 0), denominator),
    p75: quantile(0.75),
    p90: quantile(0.90)
  }
}

function phaseMetrics(rows) {
  const complete = rows.filter(row => hasLcp(row) && phases.every(key => duration(row[key])) && phases.reduce((sum, key) => sum + row[key], 0) === row.lcp_ms)
  const denominator = count(complete)
  const totals = Object.fromEntries(phases.map(key => [key, complete.reduce((sum, row) => sum + row[key] * row.weight, 0)]))
  const totalLcp = Object.values(totals).reduce((sum, duration) => sum + duration, 0)
  return {
    total: totals,
    average: Object.fromEntries(phases.map(key => [key, ratio(totals[key], denominator)])),
    share: Object.fromEntries(phases.map(key => [key, ratio(totals[key], totalLcp)])),
    count: denominator,
    rows: complete.length
  }
}

function cohortSummary(rows, allSlow) {
  const lcp = rows.filter(hasLcp)
  const slow = lcp.filter(isSlow)
  const n = count(lcp)
  const poor = count(lcp.filter(row => row.lcp_ms > 4000))
  const measurements = phaseMetrics(lcp)
  return {
    count: count(rows), rows: rows.length,
    ttfb: metrics(rows, 'ttfb_ms'), lcp: metrics(lcp, 'lcp_ms'),
    lcpCoverage: ratio(n, count(rows)),
    slowCount: count(slow), slowRate: ratio(count(slow), n),
    poorCount: poor, poorRate: ratio(poor, n),
    shareOfAllSlow: ratio(count(slow), allSlow),
    phases: measurements,
    phaseCoverage: ratio(measurements.count, n),
    slowPhases: phaseMetrics(slow),
    slowByCandidate: Object.fromEntries(candidates.map(candidate => {
      const candidateRows = slow.filter(row => row.candidate === candidate)
      return [candidate, { rows: candidateRows.length, count: count(candidateRows), phases: phaseMetrics(candidateRows) }]
    }))
  }
}

// Query only this event and normalize the relevant Cloudflare log fields before passing them here.
// Unknown sampling stays explicit. An operator can provide sample_interval when independently verified.
export function summarizeArticleCacheRum(records) {
  let rejected = 0
  const rows = records.flatMap(record => {
    if (!record || record.version !== 1 || !states.includes(record.html_cache) || !duration(record.ttfb_ms) ||
      (record.lcp_ms !== null && (!duration(record.lcp_ms) || record.lcp_ms < record.ttfb_ms)) ||
      (record.sample_interval != null && (!Number.isFinite(record.sample_interval) || record.sample_interval < 1))) {
      rejected++
      return []
    }
    return [{ ...record, weight: record.sample_interval ?? 1 }]
  })

  const totalSlow = count(rows.filter(isSlow))
  const cohorts = Object.fromEntries(states.map(state => [state, cohortSummary(rows.filter(row => row.html_cache === state), totalSlow)]))
  const strata = new Map()
  for (const row of rows) {
    if (!row.cohort || row.cohort === 'other' || (row.html_cache !== 'hit' && row.html_cache !== 'miss')) continue
    if (!dimensions.every(field => typeof row[field] === 'string' && row[field] !== 'unknown' && row[field])) continue
    const key = JSON.stringify(dimensions.map(field => row[field]))
    if (!strata.has(key)) strata.set(key, { hit: [], miss: [] })
    strata.get(key)[row.html_cache].push(row)
  }
  const overlapping = [...strata.values()].filter(group => group.hit.some(hasLcp) && group.miss.some(hasLcp))
  const matched = { hit: [], miss: [] }
  for (const group of overlapping) {
    const byLcp = { hit: group.hit.filter(hasLcp), miss: group.miss.filter(hasLcp) }
    const commonWeight = Math.min(count(byLcp.hit), count(byLcp.miss))
    for (const state of ['hit', 'miss']) {
      const scale = commonWeight / count(byLcp[state])
      matched[state].push(...byLcp[state].map(row => ({ ...row, weight: row.weight * scale })))
    }
  }
  return {
    rows: rows.length, rejected, totalSlow, unknownSamplingRows: rows.filter(row => row.sample_interval == null).length,
    cohorts,
    matched: {
      dimensions,
      strata: overlapping.length,
      eligibleRows: { hit: matched.hit.length, miss: matched.miss.length },
      means: Object.fromEntries(['hit', 'miss'].map(state => [state, {
        ttfb: metrics(matched[state], 'ttfb_ms'), lcp: metrics(matched[state], 'lcp_ms'),
        slowRate: ratio(count(matched[state].filter(isSlow)), count(matched[state]))
      }]))
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const input = process.argv[2]
  if (!input) {
    console.error('Usage: node tooling/article-cache-rum-report.mjs <normalized-event-rows.ndjson>')
    process.exitCode = 2
  } else {
    const text = await readFile(input, 'utf8')
    const rows = text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line))
    console.log(JSON.stringify(summarizeArticleCacheRum(rows), null, 2))
  }
}
