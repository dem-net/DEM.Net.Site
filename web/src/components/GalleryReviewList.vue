<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { Inbox, LoaderCircle, RefreshCw } from '@lucide/vue'
import { galleryAdmin } from '@/api/client'
import type { GalleryItem } from '@/api/types'
import GalleryReviewItem from '@/components/GalleryReviewItem.vue'
import { useGalleryAdmin } from '@/composables/gallery'

/**
 * Gallery submissions waiting for review, oldest first (GalleryAdminPage and the admin dashboard). Render it only
 * while signed in (useGalleryAdmin().signedIn): it loads when mounted.
 */
const admin = useGalleryAdmin()

const pending = shallowRef<GalleryItem[]>([])
const loading = ref(false)
const loaded = ref(false)
const reviewed = ref(0)
const error = ref<string | null>(null)
let abort: AbortController | undefined

async function loadPending() {
  abort?.abort()
  abort = new AbortController()
  const signal = abort.signal
  loading.value = true
  error.value = null
  try {
    pending.value = await admin.call((s) => galleryAdmin.pending(s, signal))
    loaded.value = true
  } catch (e) {
    if (!signal.aborted) error.value = (e as Error).message
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function onDone(id: string) {
  pending.value = pending.value.filter((i) => i.id !== id)
  reviewed.value++
}

onMounted(loadPending)
onBeforeUnmount(() => abort?.abort())
</script>

<template>
  <section>
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <p class="min-w-0 flex-1 text-sm text-ink-3" role="status">
        <template v-if="loaded">
          {{ pending.length ? `${pending.length} waiting for review, oldest first.` : 'Nothing waiting for review.' }}
          <span v-if="reviewed"> {{ reviewed }} reviewed in this session.</span>
        </template>
      </p>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="loadPending">
        <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" /> Refresh
      </button>
    </div>
    <div v-if="error" role="alert" class="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</div>
    <div v-if="loading && !loaded" class="flex items-center gap-2 text-ink-3"><LoaderCircle class="size-5 animate-spin" /> Loading…</div>
    <div v-else-if="loaded && !pending.length" class="rounded-xl border border-dashed border-line p-10 text-center">
      <Inbox class="mx-auto size-8 text-ink-3" />
    </div>
    <div class="space-y-4">
      <GalleryReviewItem v-for="item in pending" :key="item.id" :item="item" @done="onDone" />
    </div>
  </section>
</template>
