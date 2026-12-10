<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { Heart, Menu, UserRound, X } from '@lucide/vue'
import BrandIcon from '@/components/BrandIcon.vue'
import NavMenu from '@/components/NavMenu.vue'
import NewBadge from '@/components/NewBadge.vue'
import { socialLinks } from '@/content/links'
import logo from '@/assets/DEMnet_logo_long.png'
import { useCatalog } from '@/composables/useCatalog'
import { useAccount } from '@/composables/account'

const route = useRoute()
const fullBleed = computed(() => route.meta.fullBleed === true)
const menuOpen = ref(false)
watch(() => route.fullPath, () => (menuOpen.value = false))

const { error: catalogError, retry } = useCatalog()

// Signed in from an earlier visit: load the account (its role shows the admin pages; an expired session signs out).
const account = useAccount()
if (account.signedIn.value) account.refresh().catch(() => {})
const accountLabel = computed(() => (account.signedIn.value ? 'Account' : 'Sign in'))

/** `isNew` shows a "New" badge: remove it once the tool is no longer new. */
const tools: { to: string; label: string; isNew?: boolean }[] = [
  { to: '/terrain', label: 'Map to 3D' },
  { to: '/gpx', label: 'GPX to 3D' },
  { to: '/textures', label: 'Textures', isNew: true },
  { to: '/panorama', label: 'Panorama', isNew: true },
  { to: '/elevation', label: 'Elevation' },
]
/** Desktop header: the first tool stays a link, the others are grouped in a dropdown. */
const mainTool = tools[0]!
const moreTools = tools.slice(1)
/** Header shows contact channels; the footer also lists Sketchfab. */
const headerSocial = socialLinks.filter((l) => l.brand !== 'sketchfab')
const pages: { to: string; label: string; isNew?: boolean }[] = [
  { to: '/gallery', label: 'Gallery', isNew: true },
  { to: '/stats', label: 'Stats' },
  { to: '/about', label: 'About' },
]
</script>

<template>
  <div class="flex min-h-full flex-col" :class="fullBleed ? 'h-dvh' : ''">
    <header
      class="sticky top-0 z-30 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur"
    >
      <nav class="mx-auto flex h-14 items-center gap-6 px-4" :class="fullBleed ? '' : 'max-w-6xl'">
        <RouterLink to="/" class="flex shrink-0 items-center gap-2" aria-label="Elevation API home">
          <img :src="logo" alt="" class="h-7 w-auto" />
          <span class="text-sm font-semibold tracking-tight">Elevation API</span>
        </RouterLink>

        <div class="hidden flex-1 items-center gap-1 lg:flex">
          <RouterLink
            :to="mainTool.to"
            class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-ink-2 hover:bg-subtle hover:text-ink"
            active-class="!bg-accent-soft !text-accent font-medium"
          >
            {{ mainTool.label }}
            <NewBadge v-if="mainTool.isNew" />
          </RouterLink>
          <NavMenu label="More tools" :items="moreTools" />
          <RouterLink
            v-for="l in pages"
            :key="l.to"
            :to="l.to"
            class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-ink-2 hover:bg-subtle hover:text-ink"
            active-class="!bg-accent-soft !text-accent font-medium"
          >
            {{ l.label }}
            <NewBadge v-if="l.isNew" />
          </RouterLink>
        </div>

        <div class="ml-auto hidden items-center gap-0.5 xl:flex">
          <a
            v-for="l in headerSocial"
            :key="l.brand"
            :href="l.url"
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-md p-2 text-ink-3 hover:bg-subtle hover:text-ink"
            :aria-label="l.label"
            :title="l.label"
          >
            <BrandIcon :brand="l.brand" class="size-[18px]" />
          </a>
        </div>

        <!-- At lg the social links are hidden: the account link takes the right edge. -->
        <RouterLink
          to="/account"
          class="hidden items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-ink-2 hover:bg-subtle hover:text-ink lg:ml-auto lg:inline-flex xl:ml-1"
          active-class="!bg-accent-soft !text-accent font-medium"
        >
          <UserRound class="size-4" /> {{ accountLabel }}
        </RouterLink>

        <button
          type="button"
          class="ml-auto rounded-md p-2 text-ink-2 hover:bg-subtle lg:hidden"
          :aria-expanded="menuOpen"
          aria-controls="mobile-menu"
          aria-label="Menu"
          @click="menuOpen = !menuOpen"
        >
          <X v-if="menuOpen" class="size-5" />
          <Menu v-else class="size-5" />
        </button>
      </nav>

      <div v-show="menuOpen" id="mobile-menu" class="border-t border-line px-4 py-3 lg:hidden">
        <p class="field-label">Tools</p>
        <RouterLink
          v-for="l in tools"
          :key="l.to"
          :to="l.to"
          class="flex items-center gap-2 rounded-md px-2 py-2 text-ink"
          active-class="text-accent font-medium"
        >
          {{ l.label }}
          <NewBadge v-if="l.isNew" />
        </RouterLink>
        <div class="my-2 border-t border-line" />
        <RouterLink v-for="l in pages" :key="l.to" :to="l.to" class="flex items-center gap-2 rounded-md px-2 py-2 text-ink-2">
          {{ l.label }}
          <NewBadge v-if="l.isNew" />
        </RouterLink>
        <RouterLink to="/account" class="flex items-center gap-2 rounded-md px-2 py-2 text-ink-2">
          <UserRound class="size-4" /> {{ accountLabel }}
        </RouterLink>
        <div class="mt-2 flex gap-1 border-t border-line pt-3">
          <a
            v-for="l in headerSocial"
            :key="l.brand"
            :href="l.url"
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-md p-2 text-ink-2 hover:bg-subtle"
            :aria-label="l.label"
          >
            <BrandIcon :brand="l.brand" class="size-5" />
          </a>
        </div>
      </div>
    </header>

    <div
      v-if="catalogError"
      role="alert"
      class="flex flex-wrap items-center justify-center gap-3 bg-danger-soft px-4 py-2 text-sm text-danger"
    >
      The Elevation API is not responding ({{ catalogError }}).
      <button type="button" class="font-medium underline" @click="retry()">Try again</button>
    </div>

    <main class="flex-1" :class="fullBleed ? 'min-h-0' : ''">
      <RouterView />
    </main>

    <footer v-if="!fullBleed" class="border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-ink-3">
        <span>© Elevation API · built on <a class="hover:text-ink" href="https://github.com/dem-net/DEM.Net">DEM.Net</a></span>
        <RouterLink to="/about#support" class="inline-flex items-center gap-1.5 hover:text-ink">
          <Heart class="size-4 text-[#ea4aaa]" aria-hidden="true" /> Sponsor
        </RouterLink>
        <RouterLink to="/pricing" class="hover:text-ink">Pricing</RouterLink>
        <RouterLink to="/privacy" class="hover:text-ink">Privacy</RouterLink>
        <RouterLink to="/terms" class="hover:text-ink">Terms</RouterLink>
        <RouterLink to="/refunds" class="hover:text-ink">Refunds</RouterLink>
        <span class="flex flex-wrap gap-1 sm:ml-auto">
          <a
            v-for="l in socialLinks"
            :key="l.brand"
            :href="l.url"
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-md p-2 hover:bg-subtle hover:text-ink"
            :aria-label="l.label"
            :title="l.label"
          >
            <BrandIcon :brand="l.brand" class="size-[18px]" />
          </a>
        </span>
      </div>
    </footer>
  </div>
</template>
