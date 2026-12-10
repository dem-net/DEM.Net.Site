<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { KeyRound, LoaderCircle, Save, Trash2, X } from '@lucide/vue'
import { ApiError, admin } from '@/api/client'
import type { AdminPlan, AdminUser, AdminUserDetail } from '@/api/types'
import { useAccount } from '@/composables/account'
import {
  formatDateTime,
  formatDay,
  quotaText,
  subscriptionOngoing,
  subscriptionPriceText,
  subscriptionStatusText,
  userChange,
  userForm,
  type UserForm,
} from '@/composables/accountData'

/** One user: this month's use, keys, and the admin's changes (plan with optional end, status, admin role). */
const props = defineProps<{ userId: string; plans: AdminPlan[] }>()
const emit = defineEmits<{ close: []; changed: [user: AdminUser] }>()
const acc = useAccount()

const detail = shallowRef<AdminUserDetail | null>(null)
const form = ref<UserForm | null>(null)
const loading = ref(false)
const saving = ref(false)
const saved = ref(false)
const error = ref<string | null>(null)
const confirmRevoke = ref<string | null>(null)
let abort: AbortController | undefined

const isSelf = computed(() => props.userId === acc.me.value?.id)
const change = computed(() => (detail.value && form.value ? userChange(detail.value.user, form.value) : null))

async function load() {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  loading.value = true
  error.value = null
  saved.value = false
  try {
    detail.value = await acc.call((s) => admin.user(s, props.userId, signal))
    form.value = userForm(detail.value.user)
  } catch (e) {
    if (!signal.aborted) error.value = e instanceof ApiError && e.status === 404 ? 'This user no longer exists.' : (e as Error).message
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

watch(() => props.userId, load, { immediate: true })
onBeforeUnmount(() => abort?.abort())

async function save() {
  const c = change.value
  if (!c || !detail.value) return
  saving.value = true
  error.value = null
  try {
    const user = await acc.call((s) => admin.updateUser(s, props.userId, c))
    detail.value = { ...detail.value, user }
    form.value = userForm(user)
    saved.value = true
    emit('changed', user)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

async function revoke(keyId: string) {
  error.value = null
  try {
    await acc.call((s) => admin.revokeKey(s, props.userId, keyId))
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) {
      error.value = (e as Error).message
      return
    }
  } finally {
    confirmRevoke.value = null
  }
  if (detail.value) {
    const keys = detail.value.keys.filter((k) => k.id !== keyId)
    const user = { ...detail.value.user, activeKeys: keys.length }
    detail.value = { ...detail.value, keys, user }
    emit('changed', user)
  }
}
</script>

<template>
  <section class="card p-5" aria-labelledby="admin-user-title">
    <div class="flex items-start gap-3">
      <h2 id="admin-user-title" class="min-w-0 flex-1 truncate text-lg font-semibold">
        {{ detail?.user.email ?? 'User' }}
      </h2>
      <button type="button" class="rounded-md p-1.5 text-ink-3 hover:bg-subtle hover:text-ink" aria-label="Close" @click="emit('close')">
        <X class="size-5" />
      </button>
    </div>

    <div v-if="error" role="alert" class="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</div>
    <div v-if="loading && !detail" class="mt-4 flex items-center gap-2 text-ink-3"><LoaderCircle class="size-5 animate-spin" /> Loading…</div>

    <template v-if="detail && form">
      <p class="mt-1 text-sm text-ink-3">
        Joined {{ formatDay(detail.user.createdAt) }} · last sign-in {{ formatDateTime(detail.user.lastLoginAt) }}
      </p>
      <dl class="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt class="text-xs text-ink-3 uppercase">Elevation this month</dt>
          <dd class="tabular-nums">{{ quotaText(detail.usage.elevation) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-ink-3 uppercase">Generations this month</dt>
          <dd class="tabular-nums">{{ quotaText(detail.usage.generation) }}</dd>
        </div>
        <div v-if="detail.subscription" class="sm:col-span-2">
          <dt class="text-xs text-ink-3 uppercase">Paddle subscription</dt>
          <dd>
            {{ subscriptionStatusText(detail.subscription.status) }}
            <template v-if="detail.subscription.planId"> · {{ detail.subscription.planId }}</template>
            <template v-if="subscriptionPriceText(detail.subscription)"> · {{ subscriptionPriceText(detail.subscription) }}</template>
            <template v-if="detail.subscription.endsAt"> · ends {{ formatDay(detail.subscription.endsAt) }}</template>
            <template v-else-if="detail.subscription.renewsAt"> · renews {{ formatDay(detail.subscription.renewsAt) }}</template>
          </dd>
        </div>
      </dl>
      <p v-if="subscriptionOngoing(detail.subscription)" class="mt-3 text-xs text-ink-3">
        The plan follows the Paddle subscription: a change made here is replaced at its next event.
      </p>

      <form class="mt-6 grid gap-4 sm:grid-cols-2" @submit.prevent="save">
        <div>
          <label class="field-label" for="user-plan">Plan</label>
          <select id="user-plan" v-model="form.planId" class="input">
            <option v-for="p in plans" :key="p.id" :value="p.id" :disabled="!p.active && p.id !== detail.user.planId">
              {{ p.name }}{{ p.active ? '' : ' (inactive)' }}
            </option>
          </select>
        </div>
        <div>
          <label class="field-label" for="user-until">Plan ends (then Free)</label>
          <input id="user-until" v-model="form.planUntil" type="datetime-local" class="input" :disabled="form.planId === 'free'" />
          <p class="mt-1 text-xs text-ink-3">Empty: no end. For trials and comps.</p>
        </div>
        <div>
          <label class="field-label" for="user-status">Status</label>
          <select id="user-status" v-model="form.status" class="input" :disabled="isSelf">
            <option value="active">Active</option>
            <option value="suspended">Suspended (keys refused, signed out)</option>
          </select>
        </div>
        <div class="flex items-end">
          <label class="flex items-center gap-2 py-2 text-sm">
            <input v-model="form.isAdmin" type="checkbox" class="size-4 accent-[var(--c-accent)]" :disabled="isSelf" />
            Admin (this dashboard and gallery review)
          </label>
        </div>
        <div class="flex items-center gap-3 sm:col-span-2">
          <button type="submit" class="btn btn-primary" :disabled="!change || saving">
            <LoaderCircle v-if="saving" class="size-4 animate-spin" /><Save v-else class="size-4" /> Save
          </button>
          <span v-if="saved && !change" class="text-sm text-ink-3" role="status">Saved. It applies at once.</span>
          <span v-if="isSelf" class="text-sm text-ink-3">You can't suspend yourself or remove your own admin role.</span>
        </div>
      </form>

      <h3 class="mt-8 text-sm font-semibold">API keys</h3>
      <p v-if="!detail.keys.length" class="mt-2 text-sm text-ink-3">No active key.</p>
      <ul v-else class="mt-2 divide-y divide-line rounded-xl border border-line">
        <li v-for="k in detail.keys" :key="k.id" class="flex flex-wrap items-center gap-3 px-4 py-2.5">
          <KeyRound class="size-4 shrink-0 text-ink-3" />
          <div class="min-w-0 flex-1 text-sm">
            <p class="truncate">{{ k.name }} <span class="font-mono text-xs text-ink-3">{{ k.prefix }}…</span></p>
            <p class="text-xs text-ink-3">created {{ formatDay(k.createdAt) }} · last used {{ k.lastUsedAt ? formatDateTime(k.lastUsedAt) : 'never' }}</p>
          </div>
          <template v-if="confirmRevoke === k.id">
            <button type="button" class="btn btn-danger" @click="revoke(k.id)">Revoke</button>
            <button type="button" class="btn btn-secondary" @click="confirmRevoke = null">Cancel</button>
          </template>
          <button v-else type="button" class="btn btn-secondary" :aria-label="`Revoke ${k.name}`" @click="confirmRevoke = k.id">
            <Trash2 class="size-4" /> Revoke
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>
