<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { LoaderCircle, RefreshCw } from '@lucide/vue'
import { admin } from '@/api/client'
import type { DailyUsageRow, GateImpact, TopAnonymous, TopUser, UsageBucket } from '@/api/types'
import { useAccount } from '@/composables/account'
import { AUDIENCES, AUDIENCE_LABELS, formatCount, lastDays, usageSeries, usageTotals } from '@/composables/accountData'
import UsageChart from './UsageChart.vue'

/** Daily statistics (written by the API every 30 s), the busiest clients and who the anonymous gate would refuse. */
const emit = defineEmits<{ openUser: [id: string] }>()
const acc = useAccount()

const RANGES = [7, 30, 90] as const
const days = ref<(typeof RANGES)[number]>(30)
const bucket = ref<UsageBucket>('elevation')

const rows = shallowRef<DailyUsageRow[]>([])
const topUsers = shallowRef<TopUser[]>([])
const topAnonymous = shallowRef<TopAnonymous[]>([])
const gate = shallowRef<GateImpact | null>(null)
const range = shallowRef(lastDays(30, Date.now()))
const loading = ref(false)
const error = ref<string | null>(null)
let abort: AbortController | undefined

async function load() {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  const r = lastDays(days.value, Date.now())
  loading.value = true
  error.value = null
  try {
    const [daily, users, anonymous, impact] = await acc.call((s) =>
      Promise.all([
        admin.dailyUsage(s, r.from, r.to, signal),
        admin.topUsers(s, r.from, r.to, signal),
        admin.topAnonymous(s, r.from, r.to, signal),
        admin.gateImpact(s, r.from, r.to, signal),
      ]),
    )
    rows.value = daily
    topUsers.value = users
    topAnonymous.value = anonymous
    gate.value = impact
    range.value = r
  } catch (e) {
    if (!signal.aborted) error.value = (e as Error).message
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

watch(days, load, { immediate: true })
onBeforeUnmount(() => abort?.abort())

const series = computed(() => usageSeries(rows.value, bucket.value, range.value.from, range.value.to))
const totals = computed(() => usageTotals(rows.value))
const bucketLabel = computed(() => (bucket.value === 'elevation' ? 'Elevation calls' : 'Generations'))

function total(audience: string) {
  return totals.value.get(`${bucket.value}:${audience}`) ?? { requests: 0, rejectedRate: 0, rejectedQuota: 0, rejectedAuth: 0 }
}
</script>

<template>
  <div class="space-y-8">
    <div class="flex flex-wrap items-center gap-3">
      <div class="grid grid-cols-3 rounded-lg bg-subtle p-1" role="group" aria-label="Period">
        <button
          v-for="d in RANGES"
          :key="d"
          type="button"
          class="rounded-md px-3 py-1 text-sm"
          :class="days === d ? 'bg-surface font-medium shadow-sm' : 'text-ink-2'"
          :aria-pressed="days === d"
          @click="days = d"
        >
          {{ d }} days
        </button>
      </div>
      <div class="grid grid-cols-2 rounded-lg bg-subtle p-1" role="group" aria-label="Calls">
        <button
          v-for="b in ['elevation', 'generation'] as const"
          :key="b"
          type="button"
          class="rounded-md px-3 py-1 text-sm"
          :class="bucket === b ? 'bg-surface font-medium shadow-sm' : 'text-ink-2'"
          :aria-pressed="bucket === b"
          @click="bucket = b"
        >
          {{ b === 'elevation' ? 'Elevation' : 'Generation' }}
        </button>
      </div>
      <button type="button" class="btn btn-secondary ml-auto" :disabled="loading" @click="load">
        <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" /> Refresh
      </button>
    </div>

    <div v-if="error" role="alert" class="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</div>
    <div v-if="loading && !rows.length && !gate" class="flex items-center gap-2 text-ink-3"><LoaderCircle class="size-5 animate-spin" /> Loading…</div>

    <section v-if="gate">
      <h2 class="text-lg font-semibold">{{ bucketLabel }} per day</h2>
      <p class="mt-1 text-sm text-ink-3">{{ range.from }} to {{ range.to }} (UTC). Today fills in as the API writes its counts (every 30 s).</p>
      <UsageChart class="mt-4" :series="series" :label="bucketLabel" />

      <div class="mt-4 overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-xs text-ink-3 uppercase">
            <tr>
              <th class="py-2 pr-4 font-semibold">Audience</th>
              <th class="py-2 pr-4 text-right font-semibold">Served</th>
              <th class="py-2 pr-4 text-right font-semibold">Rate-limited</th>
              <th class="py-2 pr-4 text-right font-semibold">Over quota</th>
              <th class="py-2 text-right font-semibold">Key required</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line tabular-nums">
            <tr v-for="a in AUDIENCES" :key="a">
              <td class="py-2 pr-4">{{ AUDIENCE_LABELS[a] }}</td>
              <td class="py-2 pr-4 text-right">{{ formatCount(total(a).requests) }}</td>
              <td class="py-2 pr-4 text-right">{{ formatCount(total(a).rejectedRate) }}</td>
              <td class="py-2 pr-4 text-right">{{ formatCount(total(a).rejectedQuota) }}</td>
              <td class="py-2 text-right">{{ formatCount(total(a).rejectedAuth) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="gate" class="card p-5">
      <h2 class="text-lg font-semibold">Anonymous calls from outside the site</h2>
      <p class="mt-1 text-sm text-ink-2">
        The clients that will need a free key once <code>Accounts:RequireKeyAfter</code> has passed, over the period.
      </p>
      <dl class="mt-4 grid grid-cols-3 gap-4">
        <div>
          <dt class="text-xs text-ink-3 uppercase">Clients</dt>
          <dd class="text-2xl font-semibold tabular-nums">{{ formatCount(gate.clients) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-ink-3 uppercase">Calls</dt>
          <dd class="text-2xl font-semibold tabular-nums">{{ formatCount(gate.requests) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-ink-3 uppercase">Already refused</dt>
          <dd class="text-2xl font-semibold tabular-nums">{{ formatCount(gate.refused) }}</dd>
        </div>
      </dl>
    </section>

    <section v-if="gate">
      <h2 class="text-lg font-semibold">Busiest accounts</h2>
      <p v-if="!topUsers.length" class="mt-2 text-sm text-ink-3">No calls from accounts over the period.</p>
      <div v-else class="mt-3 overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-xs text-ink-3 uppercase">
            <tr>
              <th class="py-2 pr-4 font-semibold">Account</th>
              <th class="py-2 pr-4 font-semibold">Plan</th>
              <th class="py-2 pr-4 text-right font-semibold">Elevation</th>
              <th class="py-2 pr-4 text-right font-semibold">Generation</th>
              <th class="py-2 text-right font-semibold">Refused</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line tabular-nums">
            <tr v-for="u in topUsers" :key="u.userId">
              <td class="max-w-64 truncate py-2 pr-4">
                <button type="button" class="text-accent hover:underline" @click="emit('openUser', u.userId)">{{ u.email }}</button>
              </td>
              <td class="py-2 pr-4">{{ u.planId }}</td>
              <td class="py-2 pr-4 text-right">{{ formatCount(u.elevation) }}</td>
              <td class="py-2 pr-4 text-right">{{ formatCount(u.generation) }}</td>
              <td class="py-2 text-right">{{ formatCount(u.rejected) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="gate">
      <h2 class="text-lg font-semibold">Busiest anonymous clients</h2>
      <p class="mt-1 text-sm text-ink-3">Pseudonyms: the API never stores IP addresses. Kept 90 days.</p>
      <p v-if="!topAnonymous.length" class="mt-2 text-sm text-ink-3">No anonymous calls over the period.</p>
      <div v-else class="mt-3 overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-xs text-ink-3 uppercase">
            <tr>
              <th class="py-2 pr-4 font-semibold">Client</th>
              <th class="py-2 pr-4 font-semibold">Calls from</th>
              <th class="py-2 pr-4 text-right font-semibold">Days</th>
              <th class="py-2 pr-4 text-right font-semibold">Elevation</th>
              <th class="py-2 pr-4 text-right font-semibold">Generation</th>
              <th class="py-2 text-right font-semibold">Refused</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line tabular-nums">
            <tr v-for="c in topAnonymous" :key="c.clientKey">
              <td class="py-2 pr-4 font-mono text-xs">{{ c.clientKey }}</td>
              <td class="py-2 pr-4">{{ [c.fromSite && 'site', c.fromElsewhere && 'elsewhere'].filter(Boolean).join(' and ') }}</td>
              <td class="py-2 pr-4 text-right">{{ c.days }}</td>
              <td class="py-2 pr-4 text-right">{{ formatCount(c.elevation) }}</td>
              <td class="py-2 pr-4 text-right">{{ formatCount(c.generation) }}</td>
              <td class="py-2 text-right">{{ formatCount(c.rejected) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
