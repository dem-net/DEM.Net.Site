import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { api } from '@/api/client'
import type { PanoramaOptions, PanoramaResult, PanoramaView } from '@/api/types'

/**
 * Renders the panorama on demand: `generate()` sends the current view, aborting a request still in flight. The
 * last image stays on screen when the view changes afterwards; `stale` tells it no longer matches.
 */
export function usePanorama(input: () => { view: PanoramaView; options: PanoramaOptions } | null) {
  const result = shallowRef<PanoramaResult | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  /** The input the shown result was rendered from. */
  const renderedKey = ref<string | null>(null)

  let controller: AbortController | null = null
  let generation = 0

  const stale = computed(() => result.value !== null && renderedKey.value !== JSON.stringify(input()))

  async function generate() {
    const current = input()
    if (!current) return
    const key = JSON.stringify(current)
    controller?.abort()
    const c = new AbortController()
    controller = c
    const id = ++generation
    loading.value = true
    error.value = null
    try {
      const r = await api.panorama(current.view, current.options, false, c.signal)
      if (id !== generation) return
      result.value = r
      renderedKey.value = key
    } catch (e) {
      // a newer request replaced this one
      if (c.signal.aborted || id !== generation) return
      error.value = e instanceof Error ? e.message : String(e)
    } finally {
      if (id === generation) loading.value = false
    }
  }

  onBeforeUnmount(() => controller?.abort())

  return { result, loading, error, stale, generate }
}
