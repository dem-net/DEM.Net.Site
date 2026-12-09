<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Check, Copy, KeyRound, LayoutDashboard, LoaderCircle, LogOut, Mail, Plus, Trash2 } from '@lucide/vue'
import { API_BASE, API_KEY_NAME_MAX, ApiError, account as accountApi, hashParam } from '@/api/client'
import type { ApiKeyInfo, NewApiKey, Quota } from '@/api/types'
import { useAccount } from '@/composables/account'
import {
  formatCount,
  formatDateTime,
  formatDay,
  generationThrottleText,
  quotaShare,
  quotaText,
  rateLimitLabel,
  rateLimitText,
} from '@/composables/accountData'

/**
 * Registered users: sign-in by emailed link (/account#login=…), the account's plan and this month's use, and its
 * API keys. Not indexed.
 */
const route = useRoute()
const router = useRouter()
const acc = useAccount()

const email = ref('')
const requesting = ref(false)
const linkSent = ref(false)
const signingIn = ref(false)
const error = ref<string | null>(null)

const keys = shallowRef<ApiKeyInfo[]>([])
const keysLoaded = ref(false)
const newKeyName = ref('')
const creating = ref(false)
const created = shallowRef<NewApiKey | null>(null)
const copied = ref(false)
const confirmRevoke = ref<string | null>(null)
const revoking = ref<string | null>(null)
let abort: AbortController | undefined

const me = acc.me

function unavailable(e: unknown): string {
  const status = e instanceof ApiError ? e.status : 0
  if (status === 503 || status === 404) return 'Accounts are not available on the Elevation API at the moment.'
  if (status === 429) return 'Too many requests: wait a few seconds and try again.'
  return (e as Error).message
}

async function requestLink() {
  if (!email.value.trim()) return
  requesting.value = true
  error.value = null
  try {
    await acc.requestLink(email.value)
    linkSent.value = true
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 400 ? 'This email address is not valid.' : unavailable(e)
  } finally {
    requesting.value = false
  }
}

async function load() {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  error.value = null
  try {
    await acc.refresh(signal)
    keys.value = await acc.call((s) => accountApi.keys(s, signal))
    keysLoaded.value = true
  } catch (e) {
    if (!signal.aborted) error.value = unavailable(e)
  }
}

/** Signs in with a link's token: when the page opens with it, or when the link is opened in a tab already on it. */
async function signInWithLink(hash: string) {
  const login = hashParam(hash, 'login')
  if (!login) return
  // The link works once: take it out of the address bar and the history at once.
  router.replace({ path: route.path, hash: '' })
  error.value = null
  linkSent.value = false
  signingIn.value = true
  try {
    await acc.signIn(login)
  } catch (e) {
    error.value =
      e instanceof ApiError && e.status === 401
        ? 'This sign-in link has expired or was already used. Ask for a new one.'
        : unavailable(e)
  } finally {
    signingIn.value = false
  }
}

watch(() => route.hash, signInWithLink, { immediate: true })
watch(
  acc.signedIn,
  (signedIn) => {
    if (signedIn) load()
    else {
      abort?.abort()
      keys.value = []
      keysLoaded.value = false
      created.value = null
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => abort?.abort())

async function signOut() {
  await acc.signOut()
  linkSent.value = false
}

const deleteOpen = ref(false)
const deleteConfirm = ref('')
const deleting = ref(false)
const deleted = ref(false)
const deleteMatches = computed(() => !!me.value && deleteConfirm.value.trim().toLowerCase() === me.value.email.toLowerCase())

async function deleteAccount() {
  if (!deleteMatches.value) return
  deleting.value = true
  error.value = null
  try {
    await acc.deleteAccount(deleteConfirm.value)
    deleted.value = true
    deleteOpen.value = false
    deleteConfirm.value = ''
  } catch (e) {
    error.value = unavailable(e)
  } finally {
    deleting.value = false
  }
}

async function createKey() {
  creating.value = true
  error.value = null
  copied.value = false
  try {
    const k = await acc.call((s) => accountApi.createKey(s, newKeyName.value))
    created.value = k
    keys.value = [...keys.value, k.info]
    newKeyName.value = ''
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 409 ? 'You have the most keys allowed: revoke one first.' : unavailable(e)
  } finally {
    creating.value = false
  }
}

async function copyKey() {
  if (!created.value) return
  try {
    await navigator.clipboard.writeText(created.value.key)
    copied.value = true
  } catch {
    error.value = 'Copy failed: select the key and copy it.'
  }
}

async function revoke(id: string) {
  revoking.value = id
  error.value = null
  try {
    await acc.call((s) => accountApi.revokeKey(s, id))
    keys.value = keys.value.filter((k) => k.id !== id)
    if (created.value?.info.id === id) created.value = null
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) keys.value = keys.value.filter((k) => k.id !== id)
    else error.value = unavailable(e)
  } finally {
    revoking.value = null
    confirmRevoke.value = null
  }
}

const quotas = computed<{ label: string; detail: string; quota: Quota }[]>(() =>
  me.value
    ? [
        { label: 'Elevation calls', detail: 'Points, lines and intervisibility', quota: me.value.usage.elevation },
        { label: 'Generations', detail: 'Models, textures and panoramas (size estimates are free)', quota: me.value.usage.generation },
      ]
    : [],
)

const planQuotas = computed(() => {
  const p = me.value?.plan
  if (!p || (p.monthlyElevation === null && p.monthlyGeneration === null)) return 'Your plan has no monthly quota, only the rate limits below.'
  const q = (n: number | null, what: string) => (n === null ? `no quota on ${what}` : `${formatCount(n)} ${what}`)
  return `Your plan's monthly quotas: ${q(p.monthlyElevation, 'elevation calls')} and ${q(p.monthlyGeneration, 'generations')}.`
})

const example = computed(() => `curl -H "X-API-Key: ${created.value?.key ?? 'ek_…'}" "${API_BASE}/api/elevation?lat=45.8326&lon=6.8652&dataSet=SRTM_GL3"`)
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-10">
    <div class="flex flex-wrap items-start gap-3">
      <div class="min-w-64 flex-1">
        <h1 class="text-3xl font-semibold tracking-tight">Your account</h1>
        <p v-if="!acc.signedIn.value" class="mt-2 text-ink-2">
          A free account gives you API keys for your own apps and scripts, and shows how much of the Elevation API you use each
          month. There is no password: you sign in with a link sent by email.
        </p>
      </div>
      <template v-if="acc.signedIn.value">
        <RouterLink v-if="acc.isAdmin.value" to="/admin" class="btn btn-secondary">
          <LayoutDashboard class="size-4" /> Admin dashboard
        </RouterLink>
        <button type="button" class="btn btn-secondary" @click="signOut"><LogOut class="size-4" /> Sign out</button>
      </template>
    </div>

    <div v-if="error" role="alert" class="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</div>

    <div v-if="signingIn" class="mt-8 flex items-center gap-2 text-ink-3" role="status">
      <LoaderCircle class="size-5 animate-spin" /> Signing in…
    </div>

    <!-- Sign-in -->
    <section v-else-if="!acc.signedIn.value" class="mt-8 max-w-md">
      <p v-if="deleted" role="status" class="mb-6 rounded-xl border border-line p-4 text-sm text-ink-2">
        Your account was deleted, with its API keys and usage counts. You can create a new one at any time.
      </p>
      <div v-if="linkSent" role="status" class="rounded-xl border border-line p-4">
        <p class="flex items-center gap-2 font-medium"><Mail class="size-4 text-accent" /> Check your inbox</p>
        <p class="mt-1 text-sm text-ink-2">
          A sign-in link is on its way to {{ email.trim() }}. It works once, for a few minutes, in this browser or any other.
        </p>
        <button type="button" class="btn btn-secondary mt-3" @click="linkSent = false">Use another address</button>
      </div>
      <form v-else class="space-y-3" @submit.prevent="requestLink">
        <div>
          <label class="field-label" for="account-email">Email address</label>
          <input id="account-email" v-model="email" type="email" class="input" autocomplete="email" required />
        </div>
        <button type="submit" class="btn btn-primary" :disabled="requesting || !email.trim()">
          <LoaderCircle v-if="requesting" class="size-4 animate-spin" /><Mail v-else class="size-4" /> Email me a sign-in link
        </button>
        <p class="text-xs text-ink-3">
          Your account is created the first time you sign in. The site works the same without one.
          <RouterLink to="/privacy#account" class="text-accent hover:underline">What is stored</RouterLink>
        </p>
      </form>
    </section>

    <template v-else>
      <div v-if="!me && !error" class="mt-8 flex items-center gap-2 text-ink-3" role="status">
        <LoaderCircle class="size-5 animate-spin" /> Loading…
      </div>

      <!-- Plan and usage -->
      <section v-if="me" class="card mt-8 p-5">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="min-w-0 truncate font-medium">{{ me.email }}</p>
          <p class="text-sm text-ink-3">Member since {{ formatDay(me.createdAt) }}</p>
        </div>
        <p class="mt-3 text-sm text-ink-2">
          Plan: <span class="font-medium text-ink">{{ me.plan.name }}</span>
          <span v-if="me.planUntil"> until {{ formatDay(me.planUntil) }}, then Free</span>
        </p>

        <h2 class="mt-6 text-sm font-semibold">This month</h2>
        <div class="mt-3 space-y-4">
          <div v-for="q in quotas" :key="q.label">
            <div class="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span>{{ q.label }} <span class="text-ink-3">· {{ q.detail }}</span></span>
              <span class="tabular-nums text-ink-2">{{ quotaText(q.quota) }}</span>
            </div>
            <div
              v-if="q.quota.limit !== null"
              class="mt-1.5 h-2 overflow-hidden rounded-full bg-subtle"
              role="progressbar"
              :aria-label="q.label"
              :aria-valuenow="q.quota.used"
              aria-valuemin="0"
              :aria-valuemax="q.quota.limit"
            >
              <div
                class="h-full rounded-full"
                :class="quotaShare(q.quota) >= 0.9 ? 'bg-warn' : 'bg-accent'"
                :style="{ width: `${quotaShare(q.quota) * 100}%` }"
              />
            </div>
          </div>
        </div>
        <p class="mt-4 text-xs text-ink-3">
          Counts start again on {{ formatDay(me.usage.resetsAt) }} (UTC) and are updated every few seconds. {{ planQuotas }}
          While you are signed in, the tools of this site use your plan too.
        </p>

        <template v-if="me.plan.rateLimits.length">
          <h2 class="mt-6 text-sm font-semibold">Rate limits</h2>
          <dl class="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            <template v-for="l in me.plan.rateLimits" :key="l.policy">
              <dt class="text-ink-2">{{ rateLimitLabel(l.policy) }}</dt>
              <dd class="text-right tabular-nums">{{ rateLimitText(l) }}</dd>
            </template>
            <template v-if="me.plan.generationThrottle">
              <dt class="text-ink-2">Model and texture generations</dt>
              <dd class="text-right tabular-nums">{{ generationThrottleText(me.plan.generationThrottle) }}</dd>
            </template>
          </dl>
          <p class="mt-3 text-xs text-ink-3">
            Per account, whichever key or browser the calls come from. Past a limit, the API answers 429 with a
            <code>Retry-After</code> header.
          </p>
        </template>
      </section>

      <!-- API keys -->
      <section v-if="me" class="mt-10">
        <h2 class="text-xl font-semibold">API keys</h2>
        <p class="mt-2 text-sm text-ink-2">
          Send a key in the <code class="rounded bg-subtle px-1">X-API-Key</code> header of your requests to the Elevation API.
          Keep keys secret: anyone with one uses your quota. Revoke a key you no longer need, or one that leaked.
        </p>

        <div v-if="created" role="status" class="mt-4 rounded-xl border border-accent bg-accent-soft p-4">
          <p class="font-medium">Your new key “{{ created.info.name }}”</p>
          <p class="mt-1 text-sm text-ink-2">Copy it now: it won't be shown again.</p>
          <div class="mt-3 flex gap-2">
            <input class="input font-mono" :value="created.key" readonly aria-label="New API key" @focus="($event.target as HTMLInputElement).select()" />
            <button type="button" class="btn btn-secondary shrink-0" @click="copyKey">
              <Check v-if="copied" class="size-4" /><Copy v-else class="size-4" /> {{ copied ? 'Copied' : 'Copy' }}
            </button>
          </div>
        </div>

        <ul v-if="keys.length" class="mt-4 divide-y divide-line rounded-xl border border-line">
          <li v-for="k in keys" :key="k.id" class="flex flex-wrap items-center gap-3 px-4 py-3">
            <KeyRound class="size-4 shrink-0 text-ink-3" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium">{{ k.name }}</p>
              <p class="text-xs text-ink-3">
                <span class="font-mono">{{ k.prefix }}…</span> · created {{ formatDay(k.createdAt) }} · last used
                {{ k.lastUsedAt ? formatDateTime(k.lastUsedAt) : 'never' }}
              </p>
            </div>
            <template v-if="confirmRevoke === k.id">
              <span class="text-sm text-ink-2">Calls with it will be refused.</span>
              <button type="button" class="btn btn-danger" :disabled="revoking === k.id" @click="revoke(k.id)">
                <LoaderCircle v-if="revoking === k.id" class="size-4 animate-spin" /> Revoke
              </button>
              <button type="button" class="btn btn-secondary" @click="confirmRevoke = null">Cancel</button>
            </template>
            <button v-else type="button" class="btn btn-secondary" :aria-label="`Revoke ${k.name}`" @click="confirmRevoke = k.id">
              <Trash2 class="size-4" /> Revoke
            </button>
          </li>
        </ul>
        <p v-else-if="keysLoaded" class="mt-4 text-sm text-ink-3">No key yet.</p>

        <form class="mt-4 flex flex-wrap items-end gap-2" @submit.prevent="createKey">
          <div class="min-w-48 flex-1">
            <label class="field-label" for="key-name">New key name</label>
            <input
              id="key-name"
              v-model="newKeyName"
              class="input"
              :maxlength="API_KEY_NAME_MAX"
              placeholder="e.g. My hiking app"
              autocomplete="off"
            />
          </div>
          <button type="submit" class="btn btn-primary" :disabled="creating">
            <LoaderCircle v-if="creating" class="size-4 animate-spin" /><Plus v-else class="size-4" /> Create a key
          </button>
        </form>

        <h3 class="mt-8 text-sm font-semibold">Example</h3>
        <pre class="mt-2 overflow-x-auto rounded-lg bg-subtle p-3 text-xs"><code>{{ example }}</code></pre>
        <p class="mt-2 text-xs text-ink-3">
          Answers carry your plan in <code>X-RateLimit-Plan</code> and, when your plan has a monthly quota,
          <code>X-Quota-Limit</code>, <code>X-Quota-Remaining</code> and <code>X-Quota-Reset</code> (Unix time).
        </p>
      </section>

      <!-- Deletion -->
      <section v-if="me" class="mt-12 border-t border-line pt-8">
        <h2 class="text-xl font-semibold">Delete your account</h2>
        <p class="mt-2 text-sm text-ink-2">
          Your API keys stop working at once, and your account, keys and usage counts are deleted for good. The site keeps
          working without an account.
        </p>
        <button v-if="!deleteOpen" type="button" class="btn btn-secondary mt-4" @click="deleteOpen = true">
          <Trash2 class="size-4" /> Delete my account…
        </button>
        <form v-else class="mt-4 max-w-md space-y-3" @submit.prevent="deleteAccount">
          <div>
            <label class="field-label" for="delete-confirm">
              Type <span class="font-mono tracking-normal normal-case">{{ me.email }}</span> to confirm
            </label>
            <input id="delete-confirm" v-model="deleteConfirm" type="email" class="input" autocomplete="off" />
          </div>
          <div class="flex gap-2">
            <button type="submit" class="btn btn-danger" :disabled="!deleteMatches || deleting">
              <LoaderCircle v-if="deleting" class="size-4 animate-spin" /><Trash2 v-else class="size-4" /> Delete for good
            </button>
            <button type="button" class="btn btn-secondary" @click="(deleteOpen = false), (deleteConfirm = '')">Cancel</button>
          </div>
        </form>
      </section>
    </template>
  </div>
</template>
