import assert from 'node:assert/strict'
import test from 'node:test'
import { summarizeArticleCacheRum } from './article-cache-rum-report.mjs'

const scope = { version: 1, build: 'test', cohort: 'paragraph', device: 'mobile', browser: 'chromium', region: 'AS', sample_interval: 1 }
const row = (html_cache, ttfb_ms, lcp_ms, extra = {}) => ({
  ...scope, html_cache, ttfb_ms, lcp_ms, ...extra
})

test('shows within-group slow rates separately from contributions to all slow visits', () => {
  const report = summarizeArticleCacheRum([
    row('hit', 400, 1200, { discovery_ms: 0, download_ms: 0, render_ms: 800 }),
    row('hit', 900, 2500),
    row('hit', 1000, 5100, { candidate: 'image', discovery_ms: 100, download_ms: 400, render_ms: 3600 }),
    row('hit', 1000, null),
    row('miss', 2700, 4000, { discovery_ms: 0, download_ms: 0, render_ms: 1300 }),
    row('unknown', 1200, 4500),
    row('hit', -1, 1000)
  ])
  assert.equal(report.rejected, 1)
  assert.equal(report.cohorts.hit.slowRate, 1 / 3)
  assert.equal(report.cohorts.hit.shareOfAllSlow, 1 / 3)
  assert.equal(report.cohorts.hit.poorRate, 1 / 3)
  assert.equal(report.cohorts.hit.lcpCoverage, 3 / 4)
  assert.equal(report.cohorts.hit.lcp.p75, 5100)
  assert.equal(report.cohorts.hit.ttfb.mean, 825)
  assert.equal(report.cohorts.miss.slowRate, 1)
  assert.equal(report.cohorts.miss.poorRate, 0)
  assert.equal(report.cohorts.hit.phaseCoverage, 2 / 3)
  assert.equal(report.cohorts.hit.phases.share.render_ms, 4400 / 6300)
  assert.equal(report.cohorts.hit.slowPhases.average.download_ms, 400)
  assert.equal(report.cohorts.hit.slowByCandidate.image.phases.average.download_ms, 400)
  assert.equal(report.cohorts.hit.poorCount, 1)
  assert.equal(report.cohorts.unknown.shareOfAllSlow, 1 / 3)
})

test('uses explicit sampling weights and balances only common public strata', () => {
  const result = summarizeArticleCacheRum([
    row('hit', 300, 900, { sample_interval: 3 }),
    row('hit', 400, 3300, { sample_interval: 2 }),
    row('miss', 1000, 3300),
    row('miss', 2000, 5000, { region: 'EU', sample_interval: undefined }),
    row('hit', 50, 400, { cohort: 'other' })
  ])
  assert.equal(result.unknownSamplingRows, 1)
  assert.equal(result.cohorts.hit.lcp.mean, (900 * 3 + 3300 * 2 + 400) / 6)
  assert.equal(result.cohorts.hit.lcp.p90, 3300)
  assert.equal(result.matched.strata, 1)
  assert.equal(result.matched.eligibleRows.hit, 2)
  assert.equal(result.matched.eligibleRows.miss, 1)
  assert.equal(result.matched.means.miss.ttfb.mean, 1000)
  assert.equal(result.matched.means.hit.slowRate, 0.4)
})
