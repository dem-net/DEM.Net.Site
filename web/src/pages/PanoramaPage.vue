<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Map as MlMap, MapMouseEvent } from 'maplibre-gl'
import { Crosshair, ExternalLink, Map as MapIcon, Mountain, MousePointerClick, RefreshCw } from '@lucide/vue'
import { safeUrl } from '@/api/client'
import type { PanoramaOptions, PanoramaView as View } from '@/api/types'
import AddressSearch from '@/components/map/AddressSearch.vue'
import BaseMap from '@/components/map/BaseMap.vue'
import { createViewpointLayer, type ViewpointLayer } from '@/components/map/viewpointLayer'
import ImageryFields from '@/components/ImageryFields.vue'
import PanoramaView from '@/components/panorama/PanoramaView.vue'
import ShareButton from '@/components/ShareButton.vue'
import StepBlock from '@/components/StepBlock.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import ToolLayout from '@/components/ToolLayout.vue'
import {
  compassName,
  formatDistance,
  normalizeAzimuth,
  PANORAMA_DEFAULTS,
  PANORAMA_IMAGERY,
  PANORAMA_BUILDINGS_KM,
  PANORAMA_LIMITS,
  PANORAMA_LINK_KEYS,
  PANORAMA_RIDGES,
  PANORAMA_SEA,
  panoramaFromQuery,
  panoramaToQuery,
  peakLabel,
  viewpointToParam,
} from '@/composables/panorama'
import { exportPanorama } from '@/composables/panoramaExport'
import { DEFAULT_IMAGERY, useCatalog } from '@/composables/useCatalog'
import { usePanorama } from '@/composables/usePanorama'
import { claimWheel } from '@/composables/wheelLatch'

const route = useRoute()
const router = useRouter()
const linked = panoramaFromQuery(route.query)

const viewpoint = ref<{ lat: number; lon: number } | null>(linked.lat != null && linked.lon != null ? { lat: linked.lat, lon: linked.lon } : null)
const direction = reactive({
  azimuth: linked.azimuth ?? PANORAMA_DEFAULTS.azimuth,
  fov: linked.fov ?? PANORAMA_DEFAULTS.fov,
  distanceKm: linked.distanceKm ?? PANORAMA_DEFAULTS.distanceKm,
  height: linked.height ?? PANORAMA_DEFAULTS.height,
})
const options = reactive<PanoramaOptions>({
  textured: linked.textured ?? false,
  imageryProvider: linked.imageryProvider ?? PANORAMA_IMAGERY,
  textureQuality: linked.textureQuality ?? 2,
  highQuality: linked.highQuality ?? false,
  ridgeStrength: linked.ridgeStrength ?? PANORAMA_RIDGES.strength,
  ridgeSensitivity: linked.ridgeSensitivity ?? PANORAMA_RIDGES.sensitivity,
  fullExtent: linked.fullExtent ?? true,
  buildings: linked.buildings ?? false,
  buildingsKm: linked.buildingsKm ?? PANORAMA_BUILDINGS_KM,
  seaFloor: linked.seaFloor ?? false,
  zFactor: linked.zFactor ?? PANORAMA_SEA.zFactor,
  seaOpacity: linked.seaOpacity ?? PANORAMA_SEA.seaOpacity,
})
const percent = (f: number) => `${Math.round(f * 100)} %`

// Names from a link are only trusted once the catalog confirms them.
const catalog = useCatalog()
watch(
  catalog.loaded,
  (loaded) => {
    if (!loaded || catalog.imageryByName(options.imageryProvider)) return
    options.imageryProvider = catalog.imageryByName(PANORAMA_IMAGERY) ? PANORAMA_IMAGERY : DEFAULT_IMAGERY
  },
  { immediate: true },
)

// A link opens the map on its viewpoint
const initialMap = viewpoint.value ? { view: { center: [viewpoint.value.lon, viewpoint.value.lat] as [number, number], zoom: 11, bearing: 0, pitch: 0 } } : {}

const view = computed<View | null>(() => (viewpoint.value ? { ...viewpoint.value, ...direction } : null))
const pano = usePanorama(() => (view.value ? { view: view.value, options: { ...options } } : null))

// The viewpoint and azimuth stay in the address bar (like ?bbox=); the other link keys are applied once.
let urlTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => [viewpoint.value, direction.azimuth] as const,
  () => {
    clearTimeout(urlTimer)
    urlTimer = setTimeout(() => {
      const query = { ...route.query }
      for (const k of PANORAMA_LINK_KEYS) delete query[k]
      if (viewpoint.value) {
        query.vp = viewpointToParam(viewpoint.value.lat, viewpoint.value.lon)
        query.az = String(Math.round(direction.azimuth * 10) / 10)
      } else {
        delete query.vp
        delete query.az
      }
      void router.replace({ query })
    }, 400)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(urlTimer))

function shareUrl(): string {
  const q = view.value ? panoramaToQuery(view.value, options) : {}
  return `${location.origin}/panorama?${new URLSearchParams(q)}`
}

// Mobile: the map and the panorama take turns in the whole map column (tabs), Generate stays in the tab bar.
const mobileQuery = window.matchMedia('(max-width: 767.98px)')
const isMobile = ref(mobileQuery.matches)
const onMobileChange = (e: MediaQueryListEvent) => (isMobile.value = e.matches)
onMounted(() => mobileQuery.addEventListener('change', onMobileChange))
onBeforeUnmount(() => mobileQuery.removeEventListener('change', onMobileChange))
const mobileTab = ref<'map' | 'panorama'>('map')
const showStrip = computed(() => !isMobile.value || mobileTab.value === 'panorama')

function generate() {
  mobileTab.value = 'panorama'
  pano.generate()
}

// Height of the panorama strip under the map, as a share of the map column: dragged on its top edge, remembered.
const STRIP_KEY = 'dem.panoramaHeight'
const STRIP_DEFAULT = 0.5
const STRIP_RANGE = [0.2, 0.85] as const
const clampStrip = (f: number) => Math.min(STRIP_RANGE[1], Math.max(STRIP_RANGE[0], Math.round(f * 1000) / 1000))
function readStrip(): number {
  try {
    const v = Number(localStorage.getItem(STRIP_KEY))
    return v > 0 ? clampStrip(v) : STRIP_DEFAULT
  } catch {
    return STRIP_DEFAULT
  }
}
function saveStrip() {
  try {
    localStorage.setItem(STRIP_KEY, String(stripShare.value))
  } catch {
    /* storage unavailable */
  }
}
const stripShare = ref(readStrip())
const mapColumn = ref<HTMLElement>()
const resizingStrip = ref(false)
/** The cover that keeps the map from grabbing the pointer appears only once it moves: a double-click must reach the handle. */
const stripMoved = ref(false)

function onStripPointerMove(e: PointerEvent) {
  stripMoved.value = true
  const r = mapColumn.value?.getBoundingClientRect()
  if (r && r.height > 0) stripShare.value = clampStrip((r.bottom - e.clientY) / r.height)
}
function stopStripResize() {
  resizingStrip.value = false
  stripMoved.value = false
  document.body.style.removeProperty('cursor')
  document.body.style.removeProperty('user-select')
  window.removeEventListener('pointermove', onStripPointerMove)
  window.removeEventListener('pointerup', stopStripResize)
  saveStrip()
}
function startStripResize(e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  resizingStrip.value = true
  document.body.style.cursor = 'row-resize'
  document.body.style.userSelect = 'none'
  window.addEventListener('pointermove', onStripPointerMove)
  window.addEventListener('pointerup', stopStripResize)
}
function onStripKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 0.1 : 0.02
  if (e.key === 'ArrowUp') stripShare.value = clampStrip(stripShare.value + step)
  else if (e.key === 'ArrowDown') stripShare.value = clampStrip(stripShare.value - step)
  else if (e.key === 'Home') stripShare.value = STRIP_RANGE[0]
  else if (e.key === 'End') stripShare.value = STRIP_RANGE[1]
  else return
  e.preventDefault()
  saveStrip()
}
function resetStrip() {
  stripShare.value = STRIP_DEFAULT
  saveStrip()
}
onBeforeUnmount(() => {
  if (resizingStrip.value) stopStripResize()
})

// Map
const map = shallowRef<MlMap | null>(null)
let layer: ViewpointLayer | null = null
const highlight = ref<number | null>(null)
let draggingMarker = false

function onReady(m: MlMap) {
  map.value = m
  layer = createViewpointLayer(m, {
    move: (lat, lon) => (viewpoint.value = { lat, lon }),
    azimuth: (az) => (direction.azimuth = normalizeAzimuth(az)),
    dragging: (active) => (draggingMarker = active),
    peakClick: (dot) => (highlight.value = peakIndex(dot)),
  })
  layer.update(view.value)
  m.on('click', onMapClick)
  // before MapLibre's own listener (on a child element): the tail of a wheel gesture begun over the panorama
  // strip must not zoom the map
  m.getContainer().addEventListener('wheel', onMapWheel, { capture: true, passive: false })
}

function onMapWheel(e: WheelEvent) {
  if (claimWheel('map')) return
  e.preventDefault()
  e.stopPropagation()
}

function onMapClick(e: MapMouseEvent) {
  if (draggingMarker) return
  // clicks on a summit dot select it, elsewhere they move the viewpoint
  if (map.value?.queryRenderedFeatures(e.point, { layers: ['panorama-peaks'] }).length) return
  viewpoint.value = { lat: e.lngLat.lat, lon: e.lngLat.lng }
}

function useMapCentre() {
  const c = map.value?.getCenter()
  if (c) viewpoint.value = { lat: c.lat, lon: c.lng }
}

watch(view, (v) => layer?.update(v), { deep: true })
watch(
  () => [pano.result.value, highlight.value] as const,
  ([r, h]) => layer?.setPeaks(r?.peaks.filter((p) => p.visible) ?? [], h != null && r ? visibleIndex(h) : null),
)
// A new panorama has other summits
watch(pano.result, () => (highlight.value = null))

/** Map dots are the visible summits only: index there from the index in result.peaks. */
function visibleIndex(i: number): number | null {
  const r = pano.result.value
  if (!r || !r.peaks[i]?.visible) return null
  return r.peaks.slice(0, i).filter((p) => p.visible).length
}

/** Index in result.peaks of a map dot (the dots are the visible summits only). */
function peakIndex(dot: number): number | null {
  const r = pano.result.value
  if (!r) return null
  let n = -1
  const i = r.peaks.findIndex((p) => p.visible && ++n === dot)
  return i < 0 ? null : i
}

function onMapPeak(i: number | null) {
  highlight.value = i
}

function selectPeak(i: number) {
  const p = pano.result.value?.peaks[i]
  if (!p) return
  highlight.value = i
  map.value?.flyTo({ center: [p.longitude, p.latitude], zoom: Math.max(map.value.getZoom(), 11), duration: 900 })
}

onBeforeUnmount(() => {
  map.value?.off('click', onMapClick)
  map.value?.getContainer().removeEventListener('wheel', onMapWheel, { capture: true })
  layer?.destroy()
})

const downloadError = ref<string | null>(null)
async function download(places: boolean) {
  const r = pano.result.value
  if (!r) return
  downloadError.value = null
  try {
    await exportPanorama(r, `panorama-${Math.round(direction.azimuth)}deg-${compassName(direction.azimuth)}.jpg`, { places })
  } catch (e) {
    downloadError.value = e instanceof Error ? e.message : String(e)
  }
}

// Panel helpers
const FOV_PRESETS = [45, 90, 120, 180, 360]
const visiblePeaks = computed(() =>
  (pano.result.value?.peaks ?? [])
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.visible)
    .sort((a, b) => b.p.elevation - a.p.elevation)
    .slice(0, 40),
)
const visibleCount = computed(() => pano.result.value?.peaks.filter((p) => p.visible).length ?? 0)
</script>

<template>
  <ToolLayout tall-map title="Panorama" subtitle="The view from any point: the skyline as seen from there, with the names of the summits in sight.">
    <template #actions>
      <ShareButton v-if="view" :get-url="shareUrl" title="Panorama · Elevation API" />
    </template>

    <template #panel>
      <StepBlock :n="1" title="Viewpoint" :done="!!viewpoint">
        <p v-if="!viewpoint" class="mb-3 flex items-start gap-2 text-sm text-ink-2">
          <MousePointerClick class="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          {{ isMobile ? 'Tap' : 'Click' }} the map where you stand, or search for a place.
        </p>
        <div v-else class="mb-3 text-sm">
          <p class="tabular-nums">{{ viewpoint.lat.toFixed(5) }}, {{ viewpoint.lon.toFixed(5) }}</p>
          <p v-if="pano.result.value" class="text-xs text-ink-3">
            {{ pano.result.value.observer.groundElevation < 0 ? 'Sea floor' : 'Ground' }} {{ Math.round(pano.result.value.observer.groundElevation) }} m · eye
            {{ Math.round(pano.result.value.observer.eyeElevation) }} m
          </p>
          <p class="mt-1 text-xs text-ink-3">Drag the green dot to move, the white one to turn.</p>
        </div>
        <button type="button" class="btn btn-secondary px-3 py-1.5 text-xs" @click="useMapCentre">
          <Crosshair class="size-3.5" aria-hidden="true" /> Use the map centre
        </button>
        <div class="mt-4">
          <label class="field-label" for="pano-height">Eye height above the {{ options.seaFloor ? 'sea floor' : 'ground' }}: {{ direction.height }} m</label>
          <input
            id="pano-height"
            v-model.number="direction.height"
            type="range"
            :min="PANORAMA_LIMITS.height[0]"
            max="200"
            step="1"
            class="w-full accent-[var(--c-accent)]"
          />
          <p v-if="options.seaFloor" class="mt-1 text-xs text-ink-3">A diver near the bottom, or a submarine higher up.</p>
          <p v-else class="mt-1 text-xs text-ink-3">2 m for a person standing; more for a tower, a summit cross or a drone.</p>
        </div>
      </StepBlock>

      <StepBlock :n="2" title="Direction">
        <div class="space-y-4">
          <div>
            <label class="field-label" for="pano-azimuth">Looking {{ compassName(direction.azimuth) }} ({{ Math.round(direction.azimuth) }}°)</label>
            <input id="pano-azimuth" v-model.number="direction.azimuth" type="range" min="0" max="359" step="1" class="w-full accent-[var(--c-accent)]" />
          </div>
          <div>
            <label class="field-label" for="pano-fov">Field of view: {{ direction.fov }}°</label>
            <input
              id="pano-fov"
              v-model.number="direction.fov"
              type="range"
              :min="PANORAMA_LIMITS.fov[0]"
              :max="PANORAMA_LIMITS.fov[1]"
              step="5"
              class="w-full accent-[var(--c-accent)]"
            />
            <div class="mt-1 flex flex-wrap gap-1">
              <button
                v-for="f in FOV_PRESETS"
                :key="f"
                type="button"
                class="rounded-md border px-2 py-0.5 text-xs"
                :class="direction.fov === f ? 'border-accent bg-accent-soft text-ink' : 'border-line text-ink-3 hover:text-ink'"
                @click="direction.fov = f"
              >
                {{ f }}°
              </button>
            </div>
          </div>
          <div>
            <label class="field-label" for="pano-distance">Visible up to {{ direction.distanceKm }} km</label>
            <input
              id="pano-distance"
              v-model.number="direction.distanceKm"
              type="range"
              :min="PANORAMA_LIMITS.distanceKm[0]"
              :max="PANORAMA_LIMITS.distanceKm[1]"
              step="5"
              class="w-full accent-[var(--c-accent)]"
            />
            <p class="mt-1 text-xs text-ink-3">Earth curvature and refraction are taken into account.</p>
          </div>
        </div>
      </StepBlock>

      <StepBlock :n="3" title="Appearance">
        <div class="space-y-4">
          <ToggleSwitch
            v-model="options.seaFloor"
            label="Sea floor (GEBCO)"
            hint="The view under the sea, from the GEBCO bathymetry (about 460 m per cell). No imagery, buildings or names."
          />
          <template v-if="options.seaFloor">
            <div>
              <label class="field-label" for="pano-zfactor">Vertical exaggeration: ×{{ options.zFactor }}</label>
              <input
                id="pano-zfactor"
                v-model.number="options.zFactor"
                type="range"
                :min="PANORAMA_LIMITS.zFactor[0]"
                :max="PANORAMA_LIMITS.zFactor[1]"
                step="0.5"
                class="w-full accent-[var(--c-accent)]"
              />
              <p class="mt-1 text-xs text-ink-3">The sea floor is gentle at this scale: exaggeration brings out ridges and canyons.</p>
            </div>
            <div>
              <label class="field-label" for="pano-sea">Sea surface: {{ options.seaOpacity > 0 ? percent(options.seaOpacity) : 'off' }}</label>
              <input
                id="pano-sea"
                v-model.number="options.seaOpacity"
                type="range"
                :min="PANORAMA_LIMITS.seaOpacity[0]"
                :max="PANORAMA_LIMITS.seaOpacity[1]"
                step="0.05"
                class="w-full accent-[var(--c-accent)]"
              />
              <p class="mt-1 text-xs text-ink-3">A translucent sea at 0 m: the farther through water, the bluer. Off: the sea floor seen as if drained.</p>
            </div>
          </template>
          <template v-else>
          <ToggleSwitch v-model="options.textured" label="Imagery" hint="Colour the terrain with satellite imagery instead of the shaded relief" />
          <ImageryFields v-if="options.textured" v-model:provider="options.imageryProvider" v-model:quality="options.textureQuality" />
          <ToggleSwitch v-model="options.fullExtent" label="Show the valley below" hint="Down to the lowest terrain in sight. Off: a compact strip around the skyline." />
          <ToggleSwitch v-model="options.buildings" label="3D buildings" hint="Buildings near the viewpoint, with their heights and roofs." />
          <div v-if="options.buildings">
            <label class="field-label" for="pano-buildings">Buildings up to {{ options.buildingsKm }} km</label>
            <input
              id="pano-buildings"
              v-model.number="options.buildingsKm"
              type="range"
              :min="PANORAMA_LIMITS.buildingsKm[0]"
              :max="PANORAMA_LIMITS.buildingsKm[1]"
              step="0.5"
              class="w-full accent-[var(--c-accent)]"
            />
            <p v-if="pano.result.value?.buildingsAvailable === false" class="mt-1 text-xs text-ink-3">Buildings are not available on this server.</p>
          </div>
          </template>
          <ToggleSwitch v-model="options.highQuality" label="High quality" hint="Twice the resolution, sharper imagery near the viewpoint. Slower to render." />
          <div>
            <label class="field-label" for="pano-ridges">Ridge lines: {{ options.ridgeStrength > 0 ? percent(options.ridgeStrength) : 'off' }}</label>
            <input id="pano-ridges" v-model.number="options.ridgeStrength" type="range" min="0" max="1" step="0.05" class="w-full accent-[var(--c-accent)]" />
          </div>
          <div v-if="options.ridgeStrength > 0">
            <label class="field-label" for="pano-ridge-detail">Ridge line detail: {{ percent(options.ridgeSensitivity) }}</label>
            <input id="pano-ridge-detail" v-model.number="options.ridgeSensitivity" type="range" min="0" max="1" step="0.05" class="w-full accent-[var(--c-accent)]" />
            <p class="mt-1 text-xs text-ink-3">Higher also outlines the spurs and ridges standing out from their own slopes.</p>
          </div>
        </div>
      </StepBlock>

      <StepBlock v-if="pano.result.value && !options.seaFloor" :n="4" :title="`Summits in sight (${visibleCount})`">
        <p v-if="!pano.result.value.peaksAvailable" class="text-xs text-ink-3">Summit names are not available on this server.</p>
        <p v-else-if="!visibleCount" class="text-xs text-ink-3">No named summit in sight.</p>
        <ul v-else class="-mx-2 max-h-72 overflow-y-auto text-sm">
          <li v-for="{ p, i } in visiblePeaks" :key="i">
            <button
              type="button"
              class="flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left hover:bg-subtle"
              :class="highlight === i ? 'bg-accent-soft' : ''"
              @mouseenter="onMapPeak(i)"
              @mouseleave="onMapPeak(null)"
              @click="selectPeak(i)"
            >
              <span class="min-w-0 flex-1 truncate" :title="p.name">{{ peakLabel(p.name, 40) }}</span>
              <span class="shrink-0 text-xs text-ink-3 tabular-nums">{{ Math.round(p.elevation) }} m · {{ formatDistance(p.distance) }}</span>
            </button>
          </li>
        </ul>
        <p v-if="visibleCount > visiblePeaks.length" class="mt-1 text-xs text-ink-3">The {{ visiblePeaks.length }} highest are listed.</p>
      </StepBlock>

      <div v-if="pano.result.value?.attributions.length" class="border-t border-line pt-3 text-xs text-ink-3">
        <p class="field-label">Credits</p>
        <ul class="space-y-1">
          <li v-for="a in pano.result.value.attributions" :key="a.subject + a.text">
            <span class="font-medium text-ink-2">{{ a.subject }}:</span>
            <a v-if="safeUrl(a.url)" :href="safeUrl(a.url)" target="_blank" rel="noopener noreferrer" class="ml-1 inline-flex items-center gap-0.5 underline">
              {{ a.text }} <ExternalLink class="size-3" />
            </a>
            <span v-else class="ml-1">{{ a.text }}</span>
          </li>
        </ul>
      </div>
    </template>

    <template v-if="!isMobile" #footer>
      <button type="button" class="btn btn-primary w-full py-2.5" :disabled="!view || pano.loading.value" @click="generate">
        <RefreshCw v-if="pano.loading.value" class="size-4 animate-spin" aria-hidden="true" />
        <Mountain v-else class="size-4" aria-hidden="true" />
        {{ pano.loading.value ? 'Rendering…' : pano.result.value ? 'Generate again' : 'Generate panorama' }}
      </button>
      <p v-if="!view" class="mt-2 text-center text-xs text-ink-3">Choose a viewpoint on the map first.</p>
      <p v-else-if="pano.stale.value && !pano.loading.value" class="mt-2 text-center text-xs text-ink-3">The view changed since the last panorama.</p>
      <p v-if="downloadError" role="alert" class="mt-2 text-xs text-danger">{{ downloadError }}</p>
    </template>

    <template #map>
      <div ref="mapColumn" class="flex h-full flex-col">
        <!-- Mobile tab bar: map or panorama, and the primary action -->
        <div v-if="isMobile" class="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-2 py-1.5">
          <div class="flex rounded-lg border border-line p-0.5 text-sm" role="tablist" aria-label="View">
            <button
              type="button"
              role="tab"
              :aria-selected="mobileTab === 'map'"
              class="flex items-center gap-1.5 rounded-md px-3 py-1.5"
              :class="mobileTab === 'map' ? 'bg-accent-soft font-medium text-ink' : 'text-ink-3'"
              @click="mobileTab = 'map'"
            >
              <MapIcon class="size-4" aria-hidden="true" /> Map
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="mobileTab === 'panorama'"
              :disabled="!view"
              class="flex items-center gap-1.5 rounded-md px-3 py-1.5 disabled:opacity-40"
              :class="mobileTab === 'panorama' ? 'bg-accent-soft font-medium text-ink' : 'text-ink-3'"
              @click="mobileTab = 'panorama'"
            >
              <Mountain class="size-4" aria-hidden="true" /> Panorama
              <span v-if="pano.stale.value && !pano.loading.value" class="size-1.5 rounded-full bg-warn" aria-label="not up to date" />
            </button>
          </div>
          <button
            type="button"
            class="btn btn-primary ml-auto px-3 py-2 text-sm"
            :disabled="!view || pano.loading.value"
            @click="generate"
          >
            <RefreshCw v-if="pano.loading.value" class="size-4 animate-spin" aria-hidden="true" />
            <Mountain v-else class="size-4" aria-hidden="true" />
            {{ pano.loading.value ? 'Rendering…' : pano.result.value ? (pano.stale.value ? 'Update' : 'Again') : 'Generate' }}
          </button>
        </div>
        <p v-if="isMobile && downloadError" role="alert" class="shrink-0 bg-danger-soft px-3 py-1.5 text-xs text-danger">{{ downloadError }}</p>
        <div class="relative flex min-h-0 flex-1 flex-col">
        <div class="relative min-h-0 flex-1">
          <BaseMap class="[&_canvas]:cursor-crosshair" :initial="initialMap" @ready="onReady">
            <template #search><AddressSearch /></template>
          </BaseMap>
        </div>
        <!-- Mobile: covers the map (kept laid out underneath, so it can still fly to a summit) -->
        <div
          v-if="view"
          :class="
            isMobile
              ? ['absolute inset-0 z-20', showStrip ? '' : 'pointer-events-none invisible']
              : 'relative min-h-52 shrink-0 border-t border-line'
          "
          :style="isMobile ? undefined : { height: `${stripShare * 100}%` }"
        >
          <div
            v-if="!isMobile"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Panorama height"
            :aria-valuenow="Math.round(stripShare * 100)"
            :aria-valuemin="STRIP_RANGE[0] * 100"
            :aria-valuemax="STRIP_RANGE[1] * 100"
            tabindex="0"
            title="Drag to resize · double-click to reset"
            class="group absolute inset-x-0 -top-1.5 z-20 h-3 cursor-row-resize touch-none"
            @pointerdown="startStripResize"
            @dblclick="resetStrip"
            @keydown="onStripKey"
          >
            <span
              class="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 transition-colors group-hover:bg-accent group-focus-visible:bg-accent"
              :class="resizingStrip ? 'bg-accent' : 'bg-transparent'"
            />
          </div>
          <!-- While resizing, keep the map and the strip from grabbing pointer events -->
          <div v-if="stripMoved" class="fixed inset-0 z-40 cursor-row-resize" />
          <PanoramaView
            v-if="pano.result.value"
            :result="pano.result.value"
            :loading="pano.loading.value"
            :error="pano.error.value"
            :stale="pano.stale.value"
            :highlight="highlight"
            @hover="onMapPeak"
            @select="selectPeak"
            @download="download"
          />
          <div v-else class="grid h-full place-items-center bg-subtle text-sm text-ink-3" role="status">
            <p v-if="pano.error.value" class="max-w-md px-4 text-center text-danger">{{ pano.error.value }}</p>
            <p v-else-if="pano.loading.value">Rendering the panorama…</p>
            <p v-else>Set the view, then generate the panorama.</p>
          </div>
        </div>
        </div>
      </div>
    </template>
  </ToolLayout>
</template>
