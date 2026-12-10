<script setup lang="ts">
import type { AccountPlan } from '@/api/types'
import { formatCount, generationThrottleText, rateLimitLabel, rateLimitText } from '@/composables/accountData'

/** A plan's limits as a list, for the plan cards of the pricing and account pages. */
defineProps<{ plan: AccountPlan }>()
</script>

<template>
  <ul class="space-y-1 text-sm text-ink-2">
    <li>
      {{ plan.monthlyElevation === null ? 'No monthly quota on elevation calls' : `${formatCount(plan.monthlyElevation)} elevation calls a month` }}
    </li>
    <li>
      {{ plan.monthlyGeneration === null ? 'No monthly quota on generations' : `${formatCount(plan.monthlyGeneration)} generations a month` }}
    </li>
    <li v-for="l in plan.rateLimits.filter((r) => r.policy === 'point' || r.policy === 'model')" :key="l.policy">
      {{ rateLimitLabel(l.policy) }}: {{ rateLimitText(l) }}
    </li>
    <li v-if="plan.generationThrottle">Generations: {{ generationThrottleText(plan.generationThrottle) }}</li>
  </ul>
</template>
