<script setup lang="ts">
import { RouterLink } from 'vue-router'

const ISSUES_URL = 'https://github.com/dem-net/DEM.Net/issues'
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-10 px-4 py-10">
    <section>
      <h1 class="text-3xl font-semibold tracking-tight">Terms of service</h1>
      <p class="mt-2 text-sm text-ink-3">Last updated: 10 December 2026</p>
      <p class="mt-4 text-ink-2">
        These terms cover the use of elevationapi.com, the Elevation API (api.elevationapi.com) and its accounts and plans. The
        service is run by Xavier Fischer, an individual based in France ("we", "us"). By using the service, or by creating an
        account, you accept these terms.
      </p>
    </section>

    <section id="service">
      <h2 class="text-xl font-semibold">1. The service</h2>
      <p class="mt-3 text-ink-2">
        Elevation API provides elevations, elevation profiles, 3D terrain models, textures and panoramas computed from public
        elevation datasets and OpenStreetMap data, through this site and through an HTTP API. Every tool on this site can be used
        without an account. An account gives you API keys and the limits of your plan.
      </p>
    </section>

    <section id="accounts">
      <h2 class="text-xl font-semibold">2. Accounts and API keys</h2>
      <ul class="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li>You sign in with a link sent to your email address. Keep access to that address: it is how you sign in.</li>
        <li>
          Keep your API keys secret. Calls made with your keys count against your plan; revoke a key from your account page if it
          leaks.
        </li>
        <li>One person or organization, one account: don't create several accounts to get around the limits of a plan.</li>
        <li>
          You can delete your account at any time from its page. If you have a paid subscription, cancel it first.
        </li>
      </ul>
    </section>

    <section id="plans">
      <h2 class="text-xl font-semibold">3. Plans, limits and fair use</h2>
      <p class="mt-3 text-ink-2">
        Each plan has monthly quotas and rate limits, shown on the
        <RouterLink to="/pricing" class="text-accent hover:underline">pricing</RouterLink> page and on your account page. Monthly
        quotas reset on the first day of each month (UTC). Past a limit, the API refuses calls (HTTP 429) until the limit resets.
        Limits may also be lowered temporarily for everyone when the servers are under heavy load.
      </p>
    </section>

    <section id="payment">
      <h2 class="text-xl font-semibold">4. Paid plans and payment</h2>
      <p class="mt-3 text-ink-2">
        Our order process is conducted by our online reseller Paddle.com. Paddle.com is the merchant of record for all our orders:
        Paddle takes the payment, charges the applicable taxes, issues invoices, and handles billing questions and refunds.
        <a href="https://www.paddle.com/legal/checkout-buyer-terms" class="text-accent hover:underline" target="_blank" rel="noopener noreferrer">Paddle's buyer terms</a>
        apply to the purchase.
      </p>
      <ul class="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li>Paid plans are monthly subscriptions, paid in advance, that renew automatically until you cancel.</li>
        <li>
          Your account gets the plan as soon as Paddle confirms the payment. If a renewal payment fails, Paddle tries again for a
          while; if it keeps failing, the subscription ends and the account goes back to the Free plan.
        </li>
        <li>
          You can cancel at any time with "Manage subscription" on your account page. The plan stays until the end of the period
          already paid for, then the account goes back to the Free plan.
        </li>
        <li>
          Refunds follow the <RouterLink to="/refunds" class="text-accent hover:underline">refund policy</RouterLink>.
        </li>
        <li>
          We may change the price or the limits of a paid plan. We will tell subscribers by email at least 30 days before a change
          applies to them; it applies from the next renewal after that, and you can cancel before it does.
        </li>
      </ul>
    </section>

    <section id="use">
      <h2 class="text-xl font-semibold">5. Acceptable use</h2>
      <p class="mt-3 text-ink-2">Don't use the service to:</p>
      <ul class="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li>get around its limits, for example by sharing keys between unrelated parties or rotating accounts or addresses;</li>
        <li>disrupt it, probe it for vulnerabilities, or overload it;</li>
        <li>break the law, or the licenses of the data it is built on (see below).</li>
      </ul>
      <p class="mt-3 text-ink-2">
        We may suspend an account or block a client that breaks these rules or puts the service at risk. For a paid account, we
        will tell you why by email, except where the abuse is severe, and refund the unused part of the period if we end the
        account for reasons other than a breach of these terms.
      </p>
    </section>

    <section id="data">
      <h2 class="text-xl font-semibold">6. Data and what you make</h2>
      <p class="mt-3 text-ink-2">
        Elevations, models and textures are made from third-party datasets (elevation models, satellite imagery, OpenStreetMap)
        that keep their own licenses. When you publish or share what you make, keep the attributions the service gives with it,
        for example "© OpenStreetMap contributors" for buildings and roads. Within those licenses, what you generate is yours to use,
        including commercially. Content you publish to the gallery follows the
        <RouterLink to="/privacy#gallery" class="text-accent hover:underline">gallery rules</RouterLink>.
      </p>
      <p class="mt-3 text-ink-2">
        How we handle personal data is described in the <RouterLink to="/privacy" class="text-accent hover:underline">privacy</RouterLink>
        page.
      </p>
    </section>

    <section id="warranty">
      <h2 class="text-xl font-semibold">7. Availability and liability</h2>
      <p class="mt-3 text-ink-2">
        We work to keep the service available and accurate, but it is provided as is: elevation data has errors and gaps, and the
        service may be interrupted for maintenance or incidents, without a guaranteed uptime. Don't rely on it where an error could
        endanger people, such as navigation or safety decisions.
      </p>
      <p class="mt-3 text-ink-2">
        As far as the law allows, our total liability for any claim about the service is limited to the amount you paid for it in
        the 12 months before the claim, and we are not liable for indirect losses such as lost profits or data. Nothing in these
        terms limits rights that consumer protection law gives you and that cannot be waived.
      </p>
    </section>

    <section id="changes">
      <h2 class="text-xl font-semibold">8. Changes and governing law</h2>
      <p class="mt-3 text-ink-2">
        We may update these terms; the date at the top shows the latest version. Significant changes will be announced on this site,
        and by email to subscribers when they affect paid plans. These terms are governed by French law. If you are a consumer, you
        also keep the protection of the mandatory rules of the country where you live, and you may bring a claim before its
        courts.
      </p>
    </section>

    <section id="contact">
      <h2 class="text-xl font-semibold">9. Contact</h2>
      <p class="mt-3 text-ink-2">
        For orders, invoices, payments and refunds, contact Paddle at
        <a href="https://paddle.net" class="text-accent hover:underline" target="_blank" rel="noopener noreferrer">paddle.net</a>,
        or reply to the email receipt Paddle sent you. For the service itself, open an issue on
        <a :href="ISSUES_URL" class="text-accent hover:underline" target="_blank" rel="noopener noreferrer">GitHub</a>.
      </p>
    </section>
  </div>
</template>
