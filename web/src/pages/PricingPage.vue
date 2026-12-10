<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { LoaderCircle } from '@lucide/vue'
import { billing as billingApi } from '@/api/client'
import type { BillingPlan } from '@/api/types'
import PlanLimits from '@/components/PlanLimits.vue'
import { salesOpen } from '@/composables/accountData'
import { previewPrices, usePaddle } from '@/composables/paddle'

/**
 * The plans and their prices. Plans and limits come from the API (GET api/billing/plans); paid prices are Paddle's,
 * localized for the visitor's country with taxes, so Paddle.js is loaded on this page when paid plans are for sale.
 */
const plans = shallowRef<BillingPlan[]>([])
const prices = ref<Record<string, string>>({})
/** Paid plans can be bought now (else announced: "Opens soon"). */
const canBuy = ref(false)
const loading = ref(true)
const error = ref<string | null>(null)
const abort = new AbortController()

async function load() {
  try {
    const b = await billingApi.plans(abort.signal)
    plans.value = b.plans
    canBuy.value = salesOpen(b, window.location.hostname)
    loading.value = false
    const priceIds = b.plans.flatMap((p) => (p.priceId ? [p.priceId] : []))
    if (b.checkout && b.clientToken && priceIds.length) {
      prices.value = await previewPrices(await usePaddle(b.environment, b.clientToken), priceIds)
    }
  } catch (e) {
    if (abort.signal.aborted) return
    // Without Paddle the plans still show; without the API there is nothing to show
    if (!plans.value.length) error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

load()
onBeforeUnmount(() => abort.abort())
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-10 px-4 py-10">
    <section>
      <h1 class="text-3xl font-semibold tracking-tight">Pricing</h1>
      <p class="mt-4 text-ink-2">
        Every tool on this site is free and works without an account. For your own apps, a free account gives you API keys; a paid
        plan raises the limits of your keys, and of this site while you are signed in.
      </p>
    </section>

    <div v-if="loading" class="flex items-center gap-2 text-sm text-ink-3"><LoaderCircle class="size-4 animate-spin" /> Loading plans…</div>
    <div v-else-if="error" role="alert" class="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
      The plans could not be loaded ({{ error }}).
    </div>

    <section v-else class="grid gap-4 sm:grid-cols-2">
      <div v-for="p in plans" :key="p.plan.id" class="card flex flex-col p-6">
        <h2 class="text-lg font-semibold">{{ p.plan.name }}</h2>
        <p class="mt-2 text-3xl font-semibold tabular-nums">
          <template v-if="!p.priceId">Free</template>
          <template v-else-if="prices[p.priceId]">{{ prices[p.priceId] }}<span class="text-base font-normal text-ink-3"> / month</span></template>
          <span v-else class="text-base font-normal text-ink-3">Price shown at checkout</span>
        </p>
        <p class="mt-1 text-xs text-ink-3">{{ p.priceId ? 'Taxes included, for your country. Billed monthly.' : 'No card needed.' }}</p>
        <PlanLimits :plan="p.plan" class="mt-4 flex-1" />
        <span v-if="p.priceId && !canBuy" class="btn btn-secondary mt-6 cursor-default opacity-70" aria-disabled="true">Opens soon</span>
        <RouterLink v-else to="/account" class="btn mt-6" :class="p.priceId ? 'btn-primary' : 'btn-secondary'">
          {{ p.priceId ? `Get ${p.plan.name}` : 'Create a free account' }}
        </RouterLink>
      </div>
    </section>

    <section class="space-y-3 text-sm text-ink-2">
      <h2 class="text-xl font-semibold text-ink">Good to know</h2>
      <p>
        Paid plans are monthly subscriptions that renew automatically. You can cancel at any time from your account page: the plan
        stays until the end of the month you paid for. You can ask for a refund within 14 days of a payment, see the
        <RouterLink to="/refunds" class="text-accent hover:underline">refund policy</RouterLink>.
      </p>
      <p>
        Orders are processed by Paddle (paddle.com), our reseller and merchant of record: Paddle handles payment, taxes and
        invoices, and its buyer terms apply to the purchase. The service itself is described in the
        <RouterLink to="/terms" class="text-accent hover:underline">terms of service</RouterLink>.
      </p>
      <p>
        Limits apply per account, whichever key or browser the calls come from. Past a limit the API answers 429; monthly quotas
        reset on the first day of each month (UTC).
      </p>
    </section>
  </div>
</template>
