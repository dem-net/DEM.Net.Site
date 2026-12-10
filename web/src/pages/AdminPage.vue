<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { LoaderCircle } from '@lucide/vue'
import { admin } from '@/api/client'
import type { AdminPlan } from '@/api/types'
import AdminAudit from '@/components/admin/AdminAudit.vue'
import AdminBilling from '@/components/admin/AdminBilling.vue'
import AdminPlans from '@/components/admin/AdminPlans.vue'
import AdminUsage from '@/components/admin/AdminUsage.vue'
import AdminUsers from '@/components/admin/AdminUsers.vue'
import GalleryReviewList from '@/components/GalleryReviewList.vue'
import { useAccount } from '@/composables/account'

/**
 * The admin dashboard (api/admin), for accounts with the admin role, signed in on /account. The tab is kept in
 * ?tab=. Not indexed.
 */
const TABS = [
  { id: 'users', label: 'Users' },
  { id: 'usage', label: 'Usage' },
  { id: 'plans', label: 'Plans' },
  { id: 'billing', label: 'Billing' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'audit', label: 'Audit' },
] as const
type Tab = (typeof TABS)[number]['id']

const route = useRoute()
const router = useRouter()
const acc = useAccount()

const tab = computed<Tab>(() => TABS.find((t) => t.id === route.query.tab)?.id ?? 'users')
function select(t: Tab) {
  router.replace({ query: { ...route.query, tab: t === 'users' ? undefined : t } })
}

const selectedUser = ref<string | null>(null)
function openUser(id: string) {
  selectedUser.value = id
  select('users')
}

const plans = shallowRef<AdminPlan[]>([])
const loadError = ref<string | null>(null)
const checking = ref(false)
let abort: AbortController | undefined

async function loadPlans() {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  try {
    plans.value = await acc.call((s) => admin.plans(s, signal))
  } catch (e) {
    if (!signal.aborted) loadError.value = (e as Error).message
  }
}

// The role is checked again on opening (the account may have changed since the page loaded).
watch(
  acc.signedIn,
  async (signedIn) => {
    if (!signedIn) return
    checking.value = true
    loadError.value = null
    try {
      const me = await acc.refresh()
      if (me.isAdmin) await loadPlans()
    } catch (e) {
      loadError.value = (e as Error).message
    } finally {
      checking.value = false
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => abort?.abort())
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 py-10">
    <h1 class="text-3xl font-semibold tracking-tight">Admin</h1>

    <p v-if="!acc.signedIn.value" class="mt-4 text-ink-2">
      <RouterLink to="/account" class="text-accent hover:underline">Sign in</RouterLink> with an admin account to open the dashboard.
    </p>
    <div v-else-if="checking && !acc.me.value" class="mt-6 flex items-center gap-2 text-ink-3" role="status">
      <LoaderCircle class="size-5 animate-spin" /> Loading…
    </div>
    <div v-else-if="loadError" role="alert" class="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ loadError }}</div>
    <p v-else-if="acc.me.value && !acc.isAdmin.value" class="mt-4 text-ink-2">
      This page is for the site's admins. Your account is on
      <RouterLink to="/account" class="text-accent hover:underline">its own page</RouterLink>.
    </p>

    <template v-else-if="acc.isAdmin.value">
      <div class="mt-6 flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Dashboard">
        <button
          v-for="t in TABS"
          :id="`admin-tab-${t.id}`"
          :key="t.id"
          type="button"
          role="tab"
          :aria-selected="tab === t.id"
          :aria-controls="`admin-panel-${t.id}`"
          class="-mb-px border-b-2 px-4 py-2 text-sm whitespace-nowrap"
          :class="tab === t.id ? 'border-accent font-medium text-accent' : 'border-transparent text-ink-2 hover:text-ink'"
          @click="select(t.id)"
        >
          {{ t.label }}
        </button>
      </div>

      <div :id="`admin-panel-${tab}`" role="tabpanel" :aria-labelledby="`admin-tab-${tab}`" class="mt-6">
        <AdminUsers v-if="tab === 'users'" v-model:selected="selectedUser" :plans="plans" />
        <AdminUsage v-else-if="tab === 'usage'" @open-user="openUser" />
        <AdminPlans v-else-if="tab === 'plans'" :plans="plans" @saved="loadPlans" />
        <AdminBilling v-else-if="tab === 'billing'" :plans="plans" />
        <GalleryReviewList v-else-if="tab === 'gallery'" />
        <AdminAudit v-else @open-user="openUser" />
      </div>
    </template>
  </div>
</template>
