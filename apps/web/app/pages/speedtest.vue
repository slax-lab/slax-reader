<template>
  <main class="speedtest">
    <h1 class="speedtest-title">{{ $t('page.speedtest.title') }}</h1>
    <template v-if="result">
      <p class="speedtest-intro">{{ $t('page.speedtest.intro', { origin: hostName('origin'), mirror: hostName('mirror') }) }}</p>
      <ul class="speedtest-summary">
        <li>{{ $t('page.speedtest.ready', { count: result.files.length, ms: result.readyMs }) }}</li>
        <li v-for="id in hostIds" :key="id">{{ $t('page.speedtest.wins', { host: hostName(id), count: wins[id] }) }}</li>
        <li>{{ $t('page.speedtest.lazy', { host: hostName(result.lazyHost) }) }}</li>
      </ul>
      <p v-if="cachedCount" class="speedtest-note">{{ $t('page.speedtest.cached', { count: cachedCount }) }}</p>
      <div class="speedtest-table-wrap">
        <table class="speedtest-table">
          <thead>
            <tr>
              <th scope="col">{{ $t('page.speedtest.file') }}</th>
              <th scope="col">{{ $t('page.speedtest.winner') }}</th>
              <th v-for="id in hostIds" :key="id" scope="col">{{ hostName(id) }}</th>
              <th scope="col">{{ $t('page.speedtest.size') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in result.files" :key="row.path">
              <td class="speedtest-file">{{ row.path.split('/').pop() }}</td>
              <td>{{ hostName(row.winner) }}<template v-if="row.reason !== 'race'"> ({{ $t(`page.speedtest.reason_${row.reason}`) }})</template></td>
              <td v-for="id in hostIds" :key="id" :class="{ 'is-winner': row.winner === id && row.reason === 'race' }">{{ hostCell(row, id) }}</td>
              <td>{{ row.bytes === undefined ? '-' : `${(row.bytes / 1024).toFixed(1)} KB` }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <p v-else class="speedtest-intro">{{ $t('page.speedtest.disabled', { origin: origin }) }}</p>
  </main>
</template>

<script setup lang="ts">
type HostId = 'origin' | 'mirror'

interface HostResult {
  state: 'pending' | 'complete' | 'cancelled' | 'failed'
  ms?: number
  status?: number
}

interface FileResult {
  path: string
  winner: HostId
  reason: 'race' | 'timeout' | 'fallback'
  bytes?: number
  hosts: Record<HostId, HostResult>
}

// Written by the inline loader that the speedtest-race server plugin puts into this page's HTML.
interface SpeedtestResult {
  hosts: Record<HostId, string>
  files: FileResult[]
  readyMs: number
  lazyHost: HostId
}

definePageMeta({ layout: false })

const { t } = useI18n()
const hostIds: HostId[] = ['origin', 'mirror']
const result = ref<SpeedtestResult | null>(null)
const origin = ref('')
const cachedPaths = ref(new Set<string>())

const hostName = (id: HostId) => (result.value ? new URL(result.value.hosts[id]).host : '')
const wins = computed(() => Object.fromEntries(hostIds.map(id => [id, result.value?.files.filter(row => row.winner === id && row.reason === 'race').length ?? 0])) as Record<HostId, number>)
const cachedCount = computed(() => cachedPaths.value.size)

const hostCell = (row: FileResult, id: HostId) => {
  const host = row.hosts[id]
  if (id === 'origin' && cachedPaths.value.has(row.path)) return t('page.speedtest.state_cache')
  if (host.state === 'complete') return `${host.ms} ms`
  if (host.state === 'failed') return host.status ? t('page.speedtest.state_failed_status', { status: host.status }) : t('page.speedtest.state_failed')
  return t('page.speedtest.state_cancelled')
}

onMounted(() => {
  origin.value = location.host
  const data = (window as unknown as { __slaxSpeedtest?: Partial<SpeedtestResult> }).__slaxSpeedtest
  if (!data?.files || !data.hosts) return
  const loaded = data as SpeedtestResult
  // Only same-origin entries expose transfer sizes; a cross-origin response without Timing-Allow-Origin always reports 0.
  const cached = new Set<string>()
  for (const row of loaded.files) {
    const entry = performance.getEntriesByName(loaded.hosts.origin + row.path).find(item => (item as PerformanceResourceTiming).initiatorType === 'fetch') as PerformanceResourceTiming | undefined
    if (entry && entry.transferSize === 0 && entry.decodedBodySize > 0) cached.add(row.path)
  }
  cachedPaths.value = cached
  result.value = loaded
})

useHead({ title: () => `${t('page.speedtest.title')} - ${t('common.app.name')}` })
</script>

<style lang="scss" scoped>
// Positioned so it paints above the global body::before ambient gradient, as the login page does.
.speedtest {
  --style: relative box-border mx-auto max-w-960px px-20px py-40px;
  color: var(--slax-text);
  font-family: var(--slax-font-sans);
  padding-left: max(20px, env(safe-area-inset-left));
  padding-right: max(20px, env(safe-area-inset-right));
}

.speedtest-title {
  --style: m-0 mb-12px text-24px font-600 line-height-32px;
}

.speedtest-intro,
.speedtest-note {
  --style: m-0 mb-16px text-15px line-height-22px;
  color: var(--slax-text-muted);
}

.speedtest-summary {
  --style: m-0 mb-16px pl-20px text-15px line-height-24px;
}

.speedtest-table-wrap {
  --style: overflow-x-auto;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius-sm);
}

.speedtest-table {
  --style: w-full text-13px line-height-20px;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;

  th,
  td {
    --style: px-12px py-8px text-left whitespace-nowrap;
    border-bottom: 1px solid var(--slax-border);
  }

  th {
    --style: font-600;
    color: var(--slax-text-muted);
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  .speedtest-file {
    font-family: var(--slax-font-mono);
  }

  .is-winner {
    --style: font-600;
    color: var(--slax-accent);
  }
}
</style>
