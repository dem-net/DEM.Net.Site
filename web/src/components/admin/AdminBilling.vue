<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { RefreshCw } from '@lucide/vue'
import { admin } from '@/api/client'
import type { AdminPlan, BillingEvent, BillingSummary } from '@/api/types'
import { useAccount } from '@/composables/account'
import { formatCount, formatDateTime, formatMoney, subscriptionStatusText } from '@/composables/accountData'

/**
 * Paddle: subscriptions per plan and status, the monthly recurring revenue (before taxes and discounts), and the
 * latest webhook notifications with how each was applied. A failed one is sent again by Paddle.
 */
const props = defineProps<{ plans: AdminPlan[] }>()
const acc = useAccount()

const summary = shallowRef<BillingSummary | null>(null)
const events = shallowRef<BillingEvent[]>([])
const failedOnly = ref(false)
const loading = ref(false)
const error = ref<string | null>(null)
let abort: AbortController | undefined

async function load() {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  loading.value = true
  error.value = null
  try {
    const [s, e] = await Promise.all([
      acc.call((session) => admin.billingSummary(session, signal)),
      acc.call((session) => admin.billingEvents(session, failedOnly.value, signal)),
    ])
    summary.value = s
    events.value = e
  } catch (e) {
    if (!signal.aborted) error.value = (e as Error).message
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

const planName = (id: string | null) => (id === null ? 'Unknown price' : (props.plans.find((p) => p.id === id)?.name ?? id))

const forSale = computed(() => props.plans.filter((p) => p.active && p.paddlePriceId))

watch(failedOnly, load)
load()
onBeforeUnmount(() => abort?.abort())
</script>

<template>
  <div class="space-y-8">
    <div class="flex flex-wrap items-center gap-3">
      <p class="min-w-0 flex-1 text-sm text-ink-2">
        Subscriptions sold through Paddle. Plans are for sale when they are active and have a Paddle price id (Plans tab):
        <template v-if="forSale.length">{{ forSale.map((p) => p.name).join(', ') }}.</template>
        <template v-else>none yet.</template>
      </p>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
        <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" /> Refresh
      </button>
    </div>
    <div v-if="error" role="alert" class="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</div>

    <section v-if="summary">
      <h2 class="text-sm font-semibold">Monthly recurring revenue</h2>
      <p class="mt-1 text-xs text-ink-3">Active and past-due subscriptions, yearly prices divided by 12; before taxes, discounts and Paddle's fees.</p>
      <p v-if="!summary.monthlyRevenue.length" class="mt-3 text-sm text-ink-3">No paying subscription yet.</p>
      <dl v-else class="mt-3 flex flex-wrap gap-x-10 gap-y-3">
        <div v-for="r in summary.monthlyRevenue" :key="r.currency">
          <dt class="text-xs text-ink-3">{{ r.currency }} · {{ formatCount(r.subscriptions) }} subscription{{ r.subscriptions === 1 ? '' : 's' }}</dt>
          <dd class="text-2xl font-semibold tabular-nums">{{ formatMoney(r.amount, r.currency) }}</dd>
        </div>
      </dl>
    </section>

    <section v-if="summary && summary.subscriptions.length">
      <h2 class="text-sm font-semibold">Subscriptions</h2>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full max-w-xl text-sm">
          <thead class="text-left text-xs text-ink-3 uppercase">
            <tr>
              <th class="py-2 pr-4 font-semibold">Plan</th>
              <th class="py-2 pr-4 font-semibold">Status</th>
              <th class="py-2 text-right font-semibold">Count</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line tabular-nums">
            <tr v-for="c in summary.subscriptions" :key="`${c.planId}|${c.status}`">
              <td class="py-2 pr-4">{{ planName(c.planId) }}</td>
              <td class="py-2 pr-4">{{ subscriptionStatusText(c.status) }}</td>
              <td class="py-2 text-right">{{ formatCount(c.count) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <div class="flex flex-wrap items-baseline gap-3">
        <h2 class="flex-1 text-sm font-semibold">Paddle notifications</h2>
        <label class="flex items-center gap-2 text-sm">
          <input v-model="failedOnly" type="checkbox" class="size-4 accent-[var(--c-accent)]" /> Failed only
        </label>
      </div>
      <p v-if="!loading && !error && !events.length" class="mt-3 text-sm text-ink-3">
        {{ failedOnly ? 'No failed notification.' : 'No notification received yet.' }}
      </p>
      <div v-if="events.length" class="mt-3 overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-xs text-ink-3 uppercase">
            <tr>
              <th class="py-2 pr-4 font-semibold">Received</th>
              <th class="py-2 pr-4 font-semibold">Event</th>
              <th class="py-2 pr-4 font-semibold">Subscription</th>
              <th class="py-2 font-semibold">Result</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line align-top">
            <tr v-for="e in events" :key="e.eventId">
              <td class="py-2 pr-4 whitespace-nowrap text-ink-2">{{ formatDateTime(e.receivedAt) }}</td>
              <td class="py-2 pr-4">
                <div class="font-mono text-xs whitespace-nowrap">{{ e.eventType }}</div>
                <div class="font-mono text-xs text-ink-3">{{ e.eventId }}</div>
              </td>
              <td class="py-2 pr-4 font-mono text-xs">{{ e.subscriptionId ?? '—' }}</td>
              <td class="py-2 text-xs break-words">
                <span v-if="e.error" class="text-danger">Failed: {{ e.error }}</span>
                <span v-else class="text-ink-2">{{ e.result }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
