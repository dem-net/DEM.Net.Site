<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { LoaderCircle, RefreshCw } from '@lucide/vue'
import { admin } from '@/api/client'
import type { AuditEntry } from '@/api/types'
import { useAccount } from '@/composables/account'
import { formatDateTime } from '@/composables/accountData'

/** Every admin change, newest first (account_admin_audit). */
const emit = defineEmits<{ openUser: [id: string] }>()
const acc = useAccount()

const PAGE = 50
const entries = shallowRef<AuditEntry[]>([])
const more = ref(false)
const loading = ref(false)
const error = ref<string | null>(null)
let abort: AbortController | undefined

async function load(next: boolean) {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  const before = next ? (entries.value.at(-1)?.id ?? null) : null
  loading.value = true
  error.value = null
  try {
    const page = await acc.call((s) => admin.audit(s, before, signal))
    entries.value = next ? [...entries.value, ...page] : page
    more.value = page.length === PAGE
  } catch (e) {
    if (!signal.aborted) error.value = (e as Error).message
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

/** The request body, compact: `{"planId":"pro","planUntil":null}` → `planId: pro, planUntil: null`. */
function details(json: string): string {
  try {
    const v = JSON.parse(json) as Record<string, unknown>
    return Object.entries(v)
      .filter(([, x]) => x !== null && x !== undefined)
      .map(([k, x]) => `${k}: ${typeof x === 'object' ? JSON.stringify(x) : String(x)}`)
      .join(', ')
  } catch {
    return json
  }
}

load(false)
onBeforeUnmount(() => abort?.abort())
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <p class="min-w-0 flex-1 text-sm text-ink-2">Every change made in this dashboard, newest first.</p>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load(false)">
        <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" /> Refresh
      </button>
    </div>
    <div v-if="error" role="alert" class="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</div>
    <p v-if="!loading && !error && !entries.length" class="text-sm text-ink-3">No change yet.</p>
    <div v-if="entries.length" class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="text-left text-xs text-ink-3 uppercase">
          <tr>
            <th class="py-2 pr-4 font-semibold">When</th>
            <th class="py-2 pr-4 font-semibold">Admin</th>
            <th class="py-2 pr-4 font-semibold">Action</th>
            <th class="py-2 pr-4 font-semibold">Target</th>
            <th class="py-2 font-semibold">Details</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line align-top">
          <tr v-for="e in entries" :key="e.id">
            <td class="py-2 pr-4 whitespace-nowrap text-ink-2">{{ formatDateTime(e.at) }}</td>
            <td class="max-w-48 truncate py-2 pr-4">{{ e.adminEmail ?? e.adminId }}</td>
            <td class="py-2 pr-4 font-mono text-xs whitespace-nowrap">{{ e.action }}</td>
            <td class="py-2 pr-4 font-mono text-xs">
              <button v-if="e.action.startsWith('user.')" type="button" class="text-accent hover:underline" @click="emit('openUser', e.target)">
                {{ e.target.slice(0, 8) }}…
              </button>
              <template v-else>{{ e.target }}</template>
            </td>
            <td class="py-2 text-xs break-words text-ink-2">{{ details(e.details) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <button v-if="more" type="button" class="btn btn-secondary" :disabled="loading" @click="load(true)">
      <LoaderCircle v-if="loading" class="size-4 animate-spin" /> Show older
    </button>
  </div>
</template>
