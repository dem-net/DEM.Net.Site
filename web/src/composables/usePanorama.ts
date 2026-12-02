import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { api } from '@/api/client'
import type { PanoramaOptions, PanoramaResult, PanoramaView } from '@/api/types'

/** A quick draft shortly after a change, the full render once the view stops changing. */
const DRAFT_DELAY_MS = 120
const FULL_DELAY_MS = 650

/**
 * Renders the panorama as the view changes, in near real time: each change schedules a draft (smaller, coarser,
 * a few hundred ms) and, once nothing changes for a moment, the full render. A newer request aborts the one in
 * flight; the last image stays on screen meanwhile.
 */
export function usePanorama(input: () => { view: PanoramaView; options: PanoramaOptions } | null) {
  const result = shallowRef<PanoramaResult | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let controller: AbortController | null = null
  let draftTimer: ReturnType<typeof setTimeout> | undefined
  let fullTimer: ReturnType<typeof setTimeout> | undefined
  let generation = 0

  async function render(draft: boolean) {
    const current = input()
    if (!current) return
    controller?.abort()
    const c = new AbortController()
    controller = c
    const id = ++generation
    loading.value = true
    try {
      const r = await api.panorama(current.view, current.options, draft, c.signal)
      if (id !== generation) return
      result.value = r
      error.value = null
    } catch (e) {
      // a newer request replaced this one (aborted here, or refused by the server while it waited)
      if (c.signal.aborted || id !== generation) return
      error.value = e instanceof Error ? e.message : String(e)
    } finally {
      if (id === generation) loading.value = false
    }
  }

  function schedule() {
    clearTimeout(draftTimer)
    clearTimeout(fullTimer)
    if (!input()) {
      controller?.abort()
      result.value = null
      loading.value = false
      return
    }
    draftTimer = setTimeout(() => {
      draftTimer = undefined
      void render(true)
    }, DRAFT_DELAY_MS)
    fullTimer = setTimeout(() => {
      fullTimer = undefined
      void render(false)
    }, FULL_DELAY_MS)
  }

  watch(() => JSON.stringify(input()), schedule, { immediate: true })

  /** Full render now (retry button). */
  function refresh() {
    clearTimeout(draftTimer)
    clearTimeout(fullTimer)
    draftTimer = fullTimer = undefined
    void render(false)
  }

  onBeforeUnmount(() => {
    clearTimeout(draftTimer)
    clearTimeout(fullTimer)
    controller?.abort()
  })

  return { result, loading, error, refresh }
}
