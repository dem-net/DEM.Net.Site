<script setup lang="ts">
import { ref } from 'vue'
import { LoaderCircle, Pencil, Plus, Save, X } from '@lucide/vue'
import { ApiError, admin } from '@/api/client'
import type { AdminPlan } from '@/api/types'
import { useAccount } from '@/composables/account'
import { formatCount, limitText, planForm, planRequest, type PlanForm } from '@/composables/accountData'

/**
 * The plans and their limits. Changes reach the plan's users within a minute. Plans are never deleted: an inactive
 * plan is no longer offered, and its users keep it.
 */
const props = defineProps<{ plans: AdminPlan[] }>()
const emit = defineEmits<{ saved: [] }>()
const acc = useAccount()

/** The plan being edited (its id), 'new', or null. */
const editing = ref<string | null>(null)
const form = ref<PlanForm>(planForm(null))
const saving = ref(false)
const error = ref<string | null>(null)

function edit(p: AdminPlan | null) {
  editing.value = p?.id ?? 'new'
  form.value = planForm(p)
  error.value = null
}

async function save() {
  const request = planRequest(form.value)
  if (typeof request === 'string') {
    error.value = request
    return
  }
  saving.value = true
  error.value = null
  try {
    if (editing.value === 'new') await acc.call((s) => admin.createPlan(s, request))
    else await acc.call((s) => admin.updatePlan(s, request))
    editing.value = null
    emit('saved')
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 409 ? 'A plan with this id exists.' : (e as Error).message
  } finally {
    saving.value = false
  }
}

const serverDefault = (n: number | null, unit = '') => (n === null ? 'default' : `${n}${unit}`)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <p class="min-w-0 flex-1 text-sm text-ink-2">
        Limits per plan. The per-second limits are the anonymous ones times the multiplier; empty generation settings use the
        server's defaults. Users get changes within a minute.
      </p>
      <button type="button" class="btn btn-secondary" @click="edit(null)"><Plus class="size-4" /> New plan</button>
    </div>

    <form v-if="editing" class="card grid gap-4 p-5 sm:grid-cols-2" @submit.prevent="save">
      <div class="flex items-center sm:col-span-2">
        <h2 class="flex-1 text-lg font-semibold">{{ editing === 'new' ? 'New plan' : `Edit ${editing}` }}</h2>
        <button type="button" class="rounded-md p-1.5 text-ink-3 hover:bg-subtle hover:text-ink" aria-label="Close" @click="editing = null">
          <X class="size-5" />
        </button>
      </div>
      <div>
        <label class="field-label" for="plan-id">Id</label>
        <input id="plan-id" v-model="form.id" class="input font-mono" :disabled="editing !== 'new'" autocomplete="off" placeholder="e.g. pro" />
      </div>
      <div>
        <label class="field-label" for="plan-name">Name</label>
        <input id="plan-name" v-model="form.name" class="input" maxlength="60" autocomplete="off" />
      </div>
      <div>
        <label class="field-label" for="plan-elevation">Elevation calls per month</label>
        <input id="plan-elevation" v-model="form.monthlyElevation" class="input" inputmode="numeric" placeholder="Unlimited" />
      </div>
      <div>
        <label class="field-label" for="plan-generation">Generations per month</label>
        <input id="plan-generation" v-model="form.monthlyGeneration" class="input" inputmode="numeric" placeholder="Unlimited" />
      </div>
      <div>
        <label class="field-label" for="plan-rate">Rate multiplier</label>
        <input id="plan-rate" v-model="form.rateMultiplier" class="input" inputmode="decimal" />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="field-label" for="plan-window">Generation window (s)</label>
          <input id="plan-window" v-model="form.generationWindowSeconds" class="input" inputmode="numeric" placeholder="Default" />
        </div>
        <div>
          <label class="field-label" for="plan-concurrency">Concurrent</label>
          <input id="plan-concurrency" v-model="form.generationConcurrency" class="input" inputmode="numeric" placeholder="Default" />
        </div>
      </div>
      <label class="flex items-center gap-2 text-sm sm:col-span-2">
        <input v-model="form.active" type="checkbox" class="size-4 accent-[var(--c-accent)]" />
        Active (offered to users)
      </label>
      <div v-if="error" role="alert" class="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger sm:col-span-2">{{ error }}</div>
      <div class="sm:col-span-2">
        <button type="submit" class="btn btn-primary" :disabled="saving">
          <LoaderCircle v-if="saving" class="size-4 animate-spin" /><Save v-else class="size-4" /> Save
        </button>
      </div>
    </form>

    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="text-left text-xs text-ink-3 uppercase">
          <tr>
            <th class="py-2 pr-4 font-semibold">Plan</th>
            <th class="py-2 pr-4 text-right font-semibold">Elevation / month</th>
            <th class="py-2 pr-4 text-right font-semibold">Generations / month</th>
            <th class="py-2 pr-4 text-right font-semibold">Rate ×</th>
            <th class="py-2 pr-4 text-right font-semibold">Gen. window</th>
            <th class="py-2 pr-4 text-right font-semibold">Concurrent</th>
            <th class="py-2 pr-4 text-right font-semibold">Users</th>
            <th class="py-2"><span class="sr-only">Edit</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line tabular-nums">
          <tr v-for="p in props.plans" :key="p.id" :class="{ 'text-ink-3': !p.active }">
            <td class="py-2 pr-4">
              <span class="font-medium">{{ p.name }}</span> <span class="font-mono text-xs text-ink-3">{{ p.id }}</span>
              <span v-if="!p.active" class="ml-1 text-xs">(inactive)</span>
            </td>
            <td class="py-2 pr-4 text-right">{{ limitText(p.monthlyElevation) }}</td>
            <td class="py-2 pr-4 text-right">{{ limitText(p.monthlyGeneration) }}</td>
            <td class="py-2 pr-4 text-right">{{ p.rateMultiplier }}</td>
            <td class="py-2 pr-4 text-right">{{ serverDefault(p.generationWindowSeconds, ' s') }}</td>
            <td class="py-2 pr-4 text-right">{{ serverDefault(p.generationConcurrency) }}</td>
            <td class="py-2 pr-4 text-right">{{ formatCount(p.users) }}</td>
            <td class="py-2 text-right">
              <button v-if="p.id !== 'anonymous'" type="button" class="rounded-md p-1.5 text-ink-3 hover:bg-subtle hover:text-ink" :aria-label="`Edit ${p.name}`" @click="edit(p)">
                <Pencil class="size-4" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
