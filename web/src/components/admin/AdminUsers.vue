<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { ChevronLeft, ChevronRight, LoaderCircle, Search, ShieldCheck } from '@lucide/vue'
import { admin } from '@/api/client'
import type { AdminPlan, AdminUser, AdminUserPage } from '@/api/types'
import { useAccount } from '@/composables/account'
import { formatCount, formatDay } from '@/composables/accountData'
import AdminUserPanel from './AdminUserPanel.vue'

/** Accounts, newest first, filtered by email and plan; a click opens the user's panel. */
const props = defineProps<{ plans: AdminPlan[] }>()
/** The user to open (from another tab, e.g. the busiest accounts). */
const selected = defineModel<string | null>('selected', { default: null })
const acc = useAccount()

const PAGE_SIZE = 50
const q = ref('')
const plan = ref('')
const page = ref(1)
const result = shallowRef<AdminUserPage | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
let abort: AbortController | undefined
let debounce: ReturnType<typeof setTimeout> | undefined

async function load() {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  loading.value = true
  error.value = null
  try {
    result.value = await acc.call((s) => admin.users(s, { q: q.value, plan: plan.value, page: page.value, pageSize: PAGE_SIZE }, signal))
  } catch (e) {
    if (!signal.aborted) error.value = (e as Error).message
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

watch(q, () => {
  clearTimeout(debounce)
  debounce = setTimeout(() => {
    page.value = 1
    load()
  }, 300)
})
watch(plan, () => {
  page.value = 1
  load()
})
watch(page, load)
load()
onBeforeUnmount(() => {
  abort?.abort()
  clearTimeout(debounce)
})

const pages = computed(() => (result.value ? Math.max(1, Math.ceil(result.value.total / PAGE_SIZE)) : 1))
const first = computed(() => (result.value?.total ? (page.value - 1) * PAGE_SIZE + 1 : 0))
const last = computed(() => Math.min(page.value * PAGE_SIZE, result.value?.total ?? 0))

function onChanged(user: AdminUser) {
  if (!result.value) return
  result.value = { ...result.value, items: result.value.items.map((u) => (u.id === user.id ? user : u)) }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end gap-3">
      <div class="min-w-56 flex-1">
        <label class="field-label" for="user-search">Email contains</label>
        <div class="relative">
          <Search class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
          <input id="user-search" v-model="q" type="search" class="input pl-9" autocomplete="off" />
        </div>
      </div>
      <div class="w-48">
        <label class="field-label" for="user-plan-filter">Plan</label>
        <select id="user-plan-filter" v-model="plan" class="input">
          <option value="">All plans</option>
          <option v-for="p in props.plans" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </div>
    </div>

    <AdminUserPanel v-if="selected" :user-id="selected" :plans="props.plans" @close="selected = null" @changed="onChanged" />

    <div v-if="error" role="alert" class="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</div>
    <div v-if="loading && !result" class="flex items-center gap-2 text-ink-3"><LoaderCircle class="size-5 animate-spin" /> Loading…</div>

    <template v-if="result">
      <p class="text-sm text-ink-3" role="status">
        {{ result.total ? `${formatCount(first)}–${formatCount(last)} of ${formatCount(result.total)} accounts` : 'No account found.' }}
      </p>
      <div v-if="result.items.length" class="overflow-x-auto">
        <table class="w-full text-sm" :class="{ 'opacity-60': loading }">
          <thead class="text-left text-xs text-ink-3 uppercase">
            <tr>
              <th class="py-2 pr-4 font-semibold">Email</th>
              <th class="py-2 pr-4 font-semibold">Plan</th>
              <th class="py-2 pr-4 font-semibold">Status</th>
              <th class="py-2 pr-4 text-right font-semibold">Keys</th>
              <th class="py-2 pr-4 font-semibold">Joined</th>
              <th class="py-2 font-semibold">Last sign-in</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="u in result.items" :key="u.id" :class="{ 'bg-accent-soft': u.id === selected }">
              <td class="max-w-72 py-2 pr-4">
                <button type="button" class="flex max-w-full items-center gap-1.5 text-left text-accent hover:underline" @click="selected = u.id">
                  <span class="truncate">{{ u.email }}</span>
                  <ShieldCheck v-if="u.isAdmin" class="size-4 shrink-0" aria-label="Admin" />
                </button>
              </td>
              <td class="py-2 pr-4 whitespace-nowrap">
                {{ u.planName }}<span v-if="u.planUntil" class="text-ink-3"> until {{ formatDay(u.planUntil) }}</span>
              </td>
              <td class="py-2 pr-4" :class="u.status === 'suspended' ? 'font-medium text-danger' : 'text-ink-2'">
                {{ u.status === 'suspended' ? 'Suspended' : 'Active' }}
              </td>
              <td class="py-2 pr-4 text-right tabular-nums">{{ u.activeKeys }}</td>
              <td class="py-2 pr-4 whitespace-nowrap text-ink-2">{{ formatDay(u.createdAt) }}</td>
              <td class="py-2 whitespace-nowrap text-ink-2">{{ formatDay(u.lastLoginAt) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="pages > 1" class="flex items-center gap-2">
        <button type="button" class="btn btn-secondary" :disabled="page <= 1 || loading" @click="page--">
          <ChevronLeft class="size-4" /> Previous
        </button>
        <span class="text-sm text-ink-3">Page {{ page }} of {{ pages }}</span>
        <button type="button" class="btn btn-secondary" :disabled="page >= pages || loading" @click="page++">
          Next <ChevronRight class="size-4" />
        </button>
      </div>
    </template>
  </div>
</template>
