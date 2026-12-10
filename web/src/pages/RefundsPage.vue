<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-10 px-4 py-10">
    <section>
      <h1 class="text-3xl font-semibold tracking-tight">Refund policy</h1>
      <p class="mt-2 text-sm text-ink-3">Last updated: 10 December 2026</p>
      <p class="mt-4 text-ink-2">
        Paid plans are sold by Paddle.com, our reseller and merchant of record, which handles refunds. This policy applies to
        every paid plan, in addition to the rights consumer law gives you.
      </p>
    </section>

    <section id="refunds">
      <h2 class="text-xl font-semibold">14-day refunds</h2>
      <ul class="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li>
          You can ask for a full refund within 14 days of any payment, the first one or a renewal, for any reason. No need to
          explain.
        </li>
        <li>A refunded subscription is canceled, and the account goes back to the Free plan.</li>
        <li>After 14 days, payments are not refunded, except where the law requires it or as the terms of service provide.</li>
        <li>Paddle refunds to the payment method you used. Your bank may take a few days to show it.</li>
      </ul>
    </section>

    <section id="request">
      <h2 class="text-xl font-semibold">How to ask</h2>
      <p class="mt-3 text-ink-2">
        Go to <a href="https://paddle.net" class="text-accent hover:underline" target="_blank" rel="noopener noreferrer">paddle.net</a>
        and look up your order with the email address you paid with, or reply to the email receipt Paddle sent you, and ask for a
        refund.
      </p>
    </section>

    <section id="cancel">
      <h2 class="text-xl font-semibold">Cancelling instead</h2>
      <p class="mt-3 text-ink-2">
        To stop the next renewal without a refund, use "Manage subscription" on your
        <RouterLink to="/account" class="text-accent hover:underline">account page</RouterLink>: the plan stays until the end of the
        period already paid for. See also the <RouterLink to="/terms" class="text-accent hover:underline">terms of service</RouterLink>.
      </p>
    </section>
  </div>
</template>
