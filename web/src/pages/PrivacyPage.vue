<script setup lang="ts">
// The opt-out button is handled by https://m.elevationapi.com/script.js (delegated click on [data-analytics-optout]).
// The script only labels the button when the page first loads; in this SPA the page usually mounts later,
// so the initial label and state are computed here from the script's own opt-out cookie (read only).
const LABEL_IN = 'Stop measuring my visits'
const LABEL_OUT = 'Measure my visits again'
const optedOut = document.cookie.split('; ').includes('analytics_optout=1')
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-10 px-4 py-10">
    <section>
      <h1 class="text-3xl font-semibold tracking-tight">Privacy</h1>
      <p class="mt-4 text-ink-2">
        This site uses no advertising and no tracking cookies. Accounts are optional: every tool works without one. Here is what it
        measures, stores and sends.
      </p>
    </section>

    <section id="analytics">
      <h2 class="text-xl font-semibold">Audience measurement</h2>
      <p class="mt-3 text-ink-2">
        This site measures its audience anonymously, without cookies or identifiers, with a tool hosted by the association in the
        European Union. Recorded: the page viewed, the site you came from (its name only), the type of device, browser and system,
        the browser language and the approximate city derived from the IP address. The IP address is never kept: it is only used to
        count each visitor once a day, in a non-reversible form renewed daily. Statistics are kept for at most 25 months and are
        neither shared nor combined with other data. You can object to this measurement with the button below (a cookie without any
        identifier remembers your choice for 13 months).
      </p>
      <button
        type="button"
        class="btn btn-secondary mt-4"
        data-analytics-optout
        :data-label-in="LABEL_IN"
        :data-label-out="LABEL_OUT"
        :data-analytics-optout-state="optedOut ? 'out' : 'in'"
      >
        {{ optedOut ? LABEL_OUT : LABEL_IN }}
      </button>
    </section>

    <section id="storage">
      <h2 class="text-xl font-semibold">Stored in your browser</h2>
      <p class="mt-3 text-ink-2">
        Nothing that identifies you. The map style you choose, the width of the side panel and the height of the panorama are kept in your browser's local
        storage so they stay as you left them. While you publish a model on Sketchfab, a one-time sign-in check is kept for that tab
        and deleted when you come back. Only if you sign in to an account, your session (a random token and the date it ends) is
        kept in local storage, so you stay signed in for 30 days at most; signing out deletes it.
      </p>
    </section>

    <section id="account">
      <h2 class="text-xl font-semibold">Accounts and API usage</h2>
      <p class="mt-3 text-ink-2">
        If you create an <RouterLink to="/account" class="text-accent hover:underline">account</RouterLink>, the Elevation API stores
        your email address, when you joined and last signed in, your plan, and for each API key its name, its first characters and
        when it was last used. Keys, sessions and sign-in links are stored only in a non-reversible form. The API counts the calls
        made with your account, per month for your plan's quotas and per day (calls served and refused) for the site owner's
        statistics. Your email address is only used to send you sign-in links, through the Mailgun email service. You can delete your
        account at any time from its page: all of the above is deleted with it.
      </p>
      <p class="mt-3 text-ink-2">
        Paid plans are sold by Paddle (paddle.com), the merchant of record: Paddle handles the payment, taxes and invoices under its
        own privacy policy, and your card details never reach this site or the API. While plans are for sale, the
        <RouterLink to="/pricing" class="text-accent hover:underline">pricing</RouterLink> page, and your account page while you
        are signed in, load Paddle's script to show prices for your country and open its checkout. The API keeps, for your subscription, its
        Paddle identifiers, status, price and renewal date. If you have a subscription, cancel it before deleting your account.
      </p>
      <p class="mt-3 text-ink-2">
        Without an account, the API also counts calls per day, under a pseudonym computed with a secret key from the IP address (for
        IPv6, from its network part), and whether they came from this site. The IP address itself is not stored, and these counts are deleted
        after 90 days.
      </p>
    </section>

    <section id="statistics">
      <h2 class="text-xl font-semibold">Public statistics</h2>
      <p class="mt-3 text-ink-2">
        For each model or texture set generated successfully, the Elevation API keeps its area, the dataset, the type of output, the
        options it was made with, the file size and the date, and shows them to everyone on the
        <RouterLink to="/stats" class="text-accent hover:underline">statistics</RouterLink> page, where anyone can generate the same
        thing again. While a generated 3D model is still kept on the server (it is deleted after a few weeks), it can also be viewed
        there, except models made from a GPX file, which show the track. Nothing that identifies who made the request is stored with
        them: no IP address and no GPX file name. Panoramas are not part of these statistics.
      </p>
    </section>

    <section id="gallery">
      <h2 class="text-xl font-semibold">Gallery</h2>
      <p class="mt-3 text-ink-2">
        When you publish a model to the gallery, the Elevation API keeps the model, the poster image and the turntable clip made in
        your browser with the lighting settings of the 3D preview, the title, description and name or pseudonym you type, and the model's area, dataset, options, place name and
        credits. Nothing is shown before the site owner approves it; after that everyone can see and download it. A model made from
        a GPX file shows the track. No account, email address or IP address is stored with it: your IP address is only held in
        memory for an hour, to limit the number of submissions. You get a private link when you publish: it deletes the model at any
        time. The site owner can also remove any model.
      </p>
    </section>

    <section id="services">
      <h2 class="text-xl font-semibold">Services this site uses</h2>
      <p class="mt-3 text-ink-2">Your browser connects to these services, which therefore see your IP address:</p>
      <ul class="mt-3 list-disc space-y-1 pl-5 text-ink-2">
        <li>the Elevation API (api.elevationapi.com), for elevations, 3D models and panoramas;</li>
        <li>OpenFreeMap, OpenTopoMap and the AWS terrain tiles, for the map;</li>
        <li>Photon (komoot), for place search, and the place name of the area you choose;</li>
        <li>Google Fonts, for the font;</li>
        <li>Paddle, on the pricing page and on your account page, for prices and payment;</li>
        <li>Sketchfab, only when you choose to publish a model there.</li>
      </ul>
    </section>
  </div>
</template>
