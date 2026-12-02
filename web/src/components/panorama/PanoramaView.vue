<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Building2, Download, Eye, EyeOff, LoaderCircle, Minus, Plus } from '@lucide/vue'
import type { PanoramaPeak, PanoramaPlace, PanoramaResult } from '@/api/types'
import { claimWheel } from '@/composables/wheelLatch'
import { azimuthTicks, compassName, declutter, declutterPlaces, formatDistance, peakLabel, placeDescription, pointAt } from '@/composables/panorama'

/**
 * The panorama strip, docked under the map: drag to pan, wheel or buttons to zoom. Summit names sit on leader
 * lines (SVG, so they stay sharp and can be hovered); city and town names fill the room the summit names leave.
 * Hidden summits and places are shown dimmed on demand.
 */
const props = defineProps<{
  result: PanoramaResult
  loading: boolean
  error: string | null
  /** The view changed since this image was rendered. */
  stale?: boolean
  /** Index in result.peaks of the summit highlighted from outside (map). */
  highlight: number | null
}>()
const emit = defineEmits<{ hover: [index: number | null]; select: [index: number]; download: [places: boolean] }>()

const showHidden = ref(false)
const showPlaces = ref(true)
const zoom = ref(1)
const ZOOM_MAX = 4

const scroller = ref<HTMLDivElement>()
const content = ref<HTMLDivElement>()
const strip = ref({ width: 800, height: 220 })
let resizeObserver: ResizeObserver | null = null
let measured = false
onMounted(() => {
  resizeObserver = new ResizeObserver(() => {
    const el = scroller.value
    if (!el) return
    if (el.offsetWidth === strip.value.width && el.offsetHeight === strip.value.height) return
    strip.value = { width: el.offsetWidth, height: el.offsetHeight }
    // offset sizes include the scrollbars: zooming makes them appear, which must not change the scale again
    // the first real size: open on the skyline
    if (!measured) {
      measured = true
      centre()
    }
  })
  if (scroller.value) resizeObserver.observe(scroller.value)
  centre()
})
onBeforeUnmount(() => resizeObserver?.disconnect())

/**
 * Display pixels per image pixel. At zoom 1 the image fills the strip (its width or its height, whichever is
 * larger), so there is always something to pan; zooming out down to `zoomMin` shows the whole image.
 */
const SCALE_BAR = 22
const fit = computed(() => {
  const h = Math.max(1, strip.value.height - SCALE_BAR) / props.result.height
  const w = Math.max(1, strip.value.width) / props.result.width
  return { fill: Math.max(h, w), whole: Math.min(h, w) }
})
const zoomMin = computed(() => Math.min(1, fit.value.whole / fit.value.fill))
const scale = computed(() => Math.max(0.05, fit.value.fill * zoom.value))
const displayWidth = computed(() => props.result.width * scale.value)
const displayHeight = computed(() => props.result.height * scale.value)

/** Image row of the mean skyline, where the summits are. */
const skylineY = computed(() => {
  const angles = props.result.skylineAngles.filter((a): a is number => a != null)
  if (!angles.length) return props.result.height / 2
  const mean = angles.reduce((a, b) => a + b, 0) / angles.length
  const { angleTop, degreesPerPixel } = props.result.projection
  return Math.min(props.result.height, Math.max(0, (angleTop - mean) / degreesPerPixel))
})

/** Horizontally centred, the skyline a little below the middle, but never below the top of the summit names. */
function centre() {
  void nextTick(() => {
    const el = scroller.value
    if (!el) return
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    const skyline = headroom.value + skylineY.value * scale.value - (el.clientHeight - SCALE_BAR) * 0.6
    const namesTop = headroom.value + baseline.value - labelRoom.value
    el.scrollTop = Math.max(0, Math.min(skyline, namesTop))
  })
}

// A view with another width (field of view) starts centred again
watch(
  () => props.result.width,
  () => centre(),
)

const labelled = computed(() => {
  const candidates = props.result.peaks.filter((p) => p.visible || showHidden.value)
  return declutter(candidates, scale.value, 15)
})
const placeLabels = computed<PanoramaPlace[]>(() => {
  if (!showPlaces.value) return []
  const candidates = props.result.places.filter((p) => p.visible || showHidden.value)
  return declutterPlaces(candidates, labelled.value.map((p) => p.x), scale.value, 15)
})
const baseline = computed(() => {
  const ys = [...labelled.value, ...placeLabels.value].map((p) => p.y * scale.value)
  return ys.length ? Math.max(12, Math.min(...ys) - 24) : 0
})
/**
 * Height the rotated summit names need above their baseline (11 px text at 50°, at most about 7 px per character), and
 * the empty room added above the image when the names would otherwise go past its top.
 */
const LABEL_ANGLE = (50 * Math.PI) / 180
const labelRoom = computed(() => {
  if (!labelled.value.length && !placeLabels.value.length) return 0
  const chars = Math.max(
    ...labelled.value.map((p) => peakLabel(p.name, 22).length + String(Math.round(p.elevation)).length + 1),
    ...placeLabels.value.map((p) => peakLabel(p.name, 22).length),
  )
  return Math.ceil(chars * 7 * Math.sin(LABEL_ANGLE)) + 8
})
const headroom = computed(() => Math.max(0, labelRoom.value - baseline.value))
/** The room above the image takes the colour of its top row (the sky), read once the image has loaded. */
const skyColor = ref<string | null>(null)
function readSkyColor(e: Event) {
  const img = e.target as HTMLImageElement
  try {
    const c = document.createElement('canvas')
    c.width = 1
    c.height = 1
    const g = c.getContext('2d')
    if (!g) return
    g.drawImage(img, 0, 0, img.naturalWidth, 2, 0, 0, 1, 1)
    const [r, gr, b] = g.getImageData(0, 0, 1, 1).data
    skyColor.value = `rgb(${r} ${gr} ${b})`
  } catch {
    skyColor.value = null
  }
}
const ticks = computed(() => azimuthTicks(props.result, scale.value))
const hiddenCount = computed(
  () => props.result.peaks.filter((p) => !p.visible).length + (showPlaces.value ? props.result.places.filter((p) => !p.visible).length : 0),
)

const indexOf = (p: PanoramaPeak) => props.result.peaks.indexOf(p)

// Hover readout and tooltip
const hovered = ref<PanoramaPeak | null>(null)
const pointer = ref<{ x: number; y: number } | null>(null)
const readout = computed(() => {
  if (!pointer.value) return null
  const p = pointAt(props.result, pointer.value.x / scale.value, pointer.value.y / scale.value)
  return {
    direction: `${Math.round(p.azimuth)}° ${compassName(p.azimuth)}`,
    angle: `${p.angle >= 0 ? '+' : ''}${p.angle.toFixed(1)}°`,
    skyline: p.skylineDistance != null ? formatDistance(p.skylineDistance) : null,
  }
})

/** Places only show their details here: the map has its own town names. */
const hoveredPlace = ref<PanoramaPlace | null>(null)

function hoverPeak(p: PanoramaPeak | null) {
  hovered.value = p
  emit('hover', p ? indexOf(p) : null)
}

// Drag to pan, in both directions
let drag: { id: number; x: number; y: number; left: number; top: number; moved: boolean } | null = null
function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 || !scroller.value) return
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: scroller.value.scrollLeft, top: scroller.value.scrollTop, moved: false }
}
function onPointerMove(e: PointerEvent) {
  const rect = content.value?.getBoundingClientRect()
  if (rect) {
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top - headroom.value
    pointer.value = x >= 0 && y >= 0 && x <= displayWidth.value && y <= displayHeight.value ? { x, y } : null
  }
  const el = scroller.value
  if (!drag || !el || e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) > 3) {
    drag.moved = true
    // captured only once it is a drag, so a click on a summit name still reaches it
    el.setPointerCapture(e.pointerId)
  }
  if (!drag.moved) return
  el.scrollLeft = drag.left - dx
  el.scrollTop = drag.top - dy
}
function onPointerUp() {
  // after the click event that follows, so a drag ending on a summit name doesn't select it
  setTimeout(() => (drag = null))
}

function setZoom(next: number, anchorX?: number, anchorY?: number) {
  const el = scroller.value
  const z = Math.min(ZOOM_MAX, Math.max(zoomMin.value, next))
  if (!el || z === zoom.value) return
  const ax = anchorX ?? el.clientWidth / 2
  const ay = anchorY ?? (el.clientHeight - SCALE_BAR) / 2
  const imageX = (el.scrollLeft + ax) / scale.value
  const imageY = (el.scrollTop + ay) / scale.value
  zoom.value = z
  void nextTick(() => {
    el.scrollLeft = imageX * scale.value - ax
    el.scrollTop = imageY * scale.value - ay
  })
}

function onWheel(e: WheelEvent) {
  // the rest of a wheel gesture begun over the map (momentum included) is the map's
  if (!claimWheel('panorama')) {
    e.preventDefault()
    return
  }
  // vertical wheel zooms; horizontal wheel/trackpad scrolls natively
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
  e.preventDefault()
  const rect = scroller.value!.getBoundingClientRect()
  setZoom(zoom.value * Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top)
}

function select(p: PanoramaPeak) {
  if (drag?.moved) return
  emit('select', indexOf(p))
}

const highlighted = computed(() => (props.highlight != null ? props.result.peaks[props.highlight] ?? null : null))
const tooltipPeak = computed(() => hovered.value ?? highlighted.value)
</script>

<template>
  <div class="relative flex h-full flex-col bg-surface">
    <div
      ref="scroller"
      class="relative min-h-0 flex-1 cursor-grab overflow-auto overscroll-contain select-none active:cursor-grabbing"
      tabindex="0"
      aria-label="Panorama: drag or use the arrow keys to look around"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="pointer = null"
      @wheel="onWheel"
    >
      <div ref="content" class="relative mx-auto" :style="{ width: `${displayWidth}px`, paddingTop: `${headroom}px`, backgroundColor: headroom ? skyColor ?? undefined : undefined }">
        <img
          :src="result.image"
          :width="displayWidth"
          :height="displayHeight"
          alt="Panorama"
          draggable="false"
          @load="readSkyColor"
          class="block max-w-none"
          :style="{ width: `${displayWidth}px`, height: `${displayHeight}px` }"
        />

        <svg class="pointer-events-none absolute left-0 overflow-visible" :style="{ top: `${headroom}px` }" :width="displayWidth" :height="displayHeight" aria-label="Summits">
          <g
            v-for="p in labelled"
            :key="p.name + p.x"
            class="pointer-events-auto cursor-pointer outline-none"
            :class="p.visible ? '' : 'opacity-45'"
            role="button"
            tabindex="0"
            :aria-label="`${p.name}, ${Math.round(p.elevation)} m, ${formatDistance(p.distance)}${p.visible ? '' : ', hidden'}`"
            @pointerenter="hoverPeak(p)"
            @pointerleave="hoverPeak(null)"
            @focus="hoverPeak(p)"
            @blur="hoverPeak(null)"
            @click="select(p)"
            @keydown.enter="select(p)"
          >
            <line
              :x1="p.x * scale"
              :x2="p.x * scale"
              :y1="p.y * scale - 3"
              :y2="baseline"
              :stroke="tooltipPeak === p ? '#d97706' : 'rgb(28 29 31 / 0.7)'"
              :stroke-dasharray="p.visible ? undefined : '2 2'"
              stroke-width="1"
            />
            <circle :cx="p.x * scale" :cy="p.y * scale" r="2.5" :fill="tooltipPeak === p ? '#d97706' : '#1c1d1f'" />
            <text
              :transform="`translate(${p.x * scale + 2}, ${baseline - 3}) rotate(-50)`"
              class="panorama-label"
              :class="tooltipPeak === p ? 'font-semibold' : ''"
            >
              {{ peakLabel(p.name, 22) }}
              <tspan class="panorama-label-ele">{{ Math.round(p.elevation) }}</tspan>
            </text>
          </g>
          <g
            v-for="p in placeLabels"
            :key="'place' + p.name + p.x"
            class="pointer-events-auto cursor-default outline-none"
            :class="p.visible ? '' : 'opacity-45'"
            role="img"
            tabindex="0"
            :aria-label="`${p.name}, ${placeDescription(p)}, ${formatDistance(p.distance)}${p.visible ? '' : ', hidden'}`"
            @pointerenter="hoveredPlace = p"
            @pointerleave="hoveredPlace = null"
            @focus="hoveredPlace = p"
            @blur="hoveredPlace = null"
          >
            <line
              :x1="p.x * scale"
              :x2="p.x * scale"
              :y1="p.y * scale - 3"
              :y2="baseline"
              :stroke="hoveredPlace === p ? '#d97706' : 'rgb(30 58 138 / 0.7)'"
              stroke-dasharray="4 2"
              stroke-width="1"
            />
            <rect :x="p.x * scale - 2.5" :y="p.y * scale - 2.5" width="5" height="5" :fill="hoveredPlace === p ? '#d97706' : '#1e3a8a'" stroke="#fff" stroke-width="0.8" />
            <text
              :transform="`translate(${p.x * scale + 2}, ${baseline - 3}) rotate(-50)`"
              class="panorama-label panorama-label-place"
              :class="[hoveredPlace === p ? 'font-semibold' : '', p.kind === 'city' ? 'panorama-label-city' : '']"
            >
              {{ peakLabel(p.name, 22) }}
            </text>
          </g>
        </svg>

        <!-- Azimuth scale -->
        <div class="sticky bottom-0 border-t border-line bg-subtle" :style="{ width: `${displayWidth}px`, height: `${SCALE_BAR}px` }">
          <span
            v-for="t in ticks"
            :key="t.x"
            class="absolute top-0 -translate-x-1/2 text-center text-[10px] leading-none"
            :class="t.major ? 'font-semibold text-ink' : 'text-ink-3'"
            :style="{ left: `${t.x * scale}px` }"
          >
            <span class="mx-auto block w-px bg-ink-3" :class="t.major ? 'h-2' : 'h-1.5'" />
            <span class="mt-0.5 block">{{ t.label }}</span>
          </span>
        </div>
      </div>
    </div>

    <!-- Place details -->
    <div
      v-if="hoveredPlace"
      class="card pointer-events-none absolute top-2 left-2 z-10 max-w-64 px-3 py-2 text-xs shadow-md"
      role="status"
    >
      <p class="font-semibold text-ink">{{ hoveredPlace.name }}</p>
      <p class="text-ink-2">{{ placeDescription(hoveredPlace) }}</p>
      <p class="text-ink-2">
        {{ Math.round(hoveredPlace.elevation) }} m · {{ formatDistance(hoveredPlace.distance) }} · {{ Math.round(hoveredPlace.azimuth) }}° {{ compassName(hoveredPlace.azimuth) }}
      </p>
      <p v-if="!hoveredPlace.visible" class="text-warn">Hidden by nearer terrain</p>
    </div>

    <!-- Summit details -->
    <div
      v-else-if="tooltipPeak"
      class="card pointer-events-none absolute top-2 left-2 z-10 max-w-64 px-3 py-2 text-xs shadow-md"
      role="status"
    >
      <p class="font-semibold text-ink">{{ tooltipPeak.name }}</p>
      <p class="text-ink-2">
        {{ Math.round(tooltipPeak.elevation) }} m · {{ formatDistance(tooltipPeak.distance) }} · {{ Math.round(tooltipPeak.azimuth) }}° {{ compassName(tooltipPeak.azimuth) }}
      </p>
      <p v-if="!tooltipPeak.visible" class="text-warn">Hidden by nearer terrain</p>
    </div>

    <!-- Toolbar -->
    <div class="absolute top-2 right-2 z-10 flex items-center gap-1.5">
      <span v-if="loading" class="card flex items-center gap-1.5 px-2 py-1 text-xs text-ink-2" role="status">
        <LoaderCircle class="size-3.5 animate-spin text-accent" aria-hidden="true" /> Rendering…
      </span>
      <span v-else-if="stale" class="card px-2 py-1 text-xs text-ink-3" title="The view changed: generate again to update">Not up to date</span>
      <span v-else-if="result.draft" class="card px-2 py-1 text-xs text-ink-3">Draft</span>
      <button
        v-if="hiddenCount"
        type="button"
        class="btn btn-secondary px-2 py-1 text-xs"
        :aria-pressed="showHidden"
        :title="showHidden ? 'Hide the names hidden by nearer terrain' : 'Also show the summits and towns hidden by nearer terrain'"
        @click="showHidden = !showHidden"
      >
        <component :is="showHidden ? EyeOff : Eye" class="size-3.5" aria-hidden="true" />
        {{ showHidden ? 'Visible only' : `Hidden (${hiddenCount})` }}
      </button>
      <button
        v-if="result.places.length"
        type="button"
        class="btn btn-secondary px-2 py-1 text-xs"
        :class="showPlaces ? '!border-accent !text-accent' : ''"
        :aria-pressed="showPlaces"
        :title="showPlaces ? 'Hide the names of cities and towns' : 'Show the names of cities and towns'"
        @click="showPlaces = !showPlaces"
      >
        <Building2 class="size-3.5" aria-hidden="true" /> Towns
      </button>
      <div class="flex">
        <button type="button" class="btn btn-secondary rounded-r-none px-2 py-1" aria-label="Zoom out" :disabled="zoom <= zoomMin" @click="setZoom(zoom / 1.4)">
          <Minus class="size-3.5" />
        </button>
        <button type="button" class="btn btn-secondary -ml-px rounded-l-none px-2 py-1" aria-label="Zoom in" :disabled="zoom >= ZOOM_MAX" @click="setZoom(zoom * 1.4)">
          <Plus class="size-3.5" />
        </button>
      </div>
      <button type="button" class="btn btn-primary px-2.5 py-1 text-xs" :disabled="loading || result.draft" @click="emit('download', showPlaces && result.places.length > 0)">
        <Download class="size-3.5" aria-hidden="true" /> Image
      </button>
    </div>

    <p v-if="error" role="alert" class="absolute bottom-8 left-2 z-10 rounded-md bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{{ error }}</p>
    <p v-if="readout" class="pointer-events-none absolute right-2 bottom-7 z-10 rounded bg-surface/85 px-1.5 py-0.5 text-[11px] text-ink-2 tabular-nums">
      {{ readout.direction }} · {{ readout.angle }}<template v-if="readout.skyline"> · skyline {{ readout.skyline }}</template>
    </p>
  </div>
</template>

<style scoped>
.panorama-label {
  font-size: 11px;
  fill: #1c1d1f;
  paint-order: stroke;
  stroke: rgb(255 255 255 / 0.9);
  stroke-width: 3px;
  stroke-linejoin: round;
}
.panorama-label-place {
  fill: #1e3a8a;
  font-style: italic;
}
.panorama-label-city {
  font-size: 12px;
}
.panorama-label-ele {
  fill: #45474c;
  font-size: 10px;
}
</style>
