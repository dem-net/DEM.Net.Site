<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Download, Eye, EyeOff, LoaderCircle, Minus, Plus } from '@lucide/vue'
import type { PanoramaPeak, PanoramaResult } from '@/api/types'
import { azimuthTicks, compassName, declutter, formatDistance, peakLabel, pointAt } from '@/composables/panorama'

/**
 * The panorama strip, docked under the map: drag to pan, wheel or buttons to zoom. Summit names sit on leader
 * lines (SVG, so they stay sharp and can be hovered); hidden summits are shown dimmed on demand.
 */
const props = defineProps<{
  result: PanoramaResult
  loading: boolean
  error: string | null
  /** Index in result.peaks of the summit highlighted from outside (map). */
  highlight: number | null
}>()
const emit = defineEmits<{ hover: [index: number | null]; select: [index: number]; download: [] }>()

const showHidden = ref(false)
const zoom = ref(1)
const ZOOM_MIN = 0.5
const ZOOM_MAX = 4

const scroller = ref<HTMLDivElement>()
const stripHeight = ref(220)
let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  resizeObserver = new ResizeObserver(() => (stripHeight.value = scroller.value?.clientHeight ?? 220))
  if (scroller.value) resizeObserver.observe(scroller.value)
  centre()
})
onBeforeUnmount(() => resizeObserver?.disconnect())

/** Display pixels per image pixel: the image fits the strip's height, times the user's zoom. */
const SCALE_BAR = 22
const scale = computed(() => Math.max(0.1, ((stripHeight.value - SCALE_BAR) / props.result.height) * zoom.value))
const displayWidth = computed(() => props.result.width * scale.value)
const displayHeight = computed(() => props.result.height * scale.value)

function centre() {
  void nextTick(() => {
    const el = scroller.value
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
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
const baseline = computed(() => {
  const ys = labelled.value.map((p) => p.y * scale.value)
  return ys.length ? Math.max(12, Math.min(...ys) - 24) : 0
})
const ticks = computed(() => azimuthTicks(props.result, scale.value))
const hiddenCount = computed(() => props.result.peaks.filter((p) => !p.visible).length)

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

function hoverPeak(p: PanoramaPeak | null) {
  hovered.value = p
  emit('hover', p ? indexOf(p) : null)
}

// Drag to pan
let drag: { x: number; scroll: number; moved: boolean } | null = null
function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 || !scroller.value) return
  drag = { x: e.clientX, scroll: scroller.value.scrollLeft, moved: false }
}
function onPointerMove(e: PointerEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  pointer.value = { x: e.clientX - rect.left, y: e.clientY - rect.top }
  if (!drag || !scroller.value) return
  const dx = e.clientX - drag.x
  if (Math.abs(dx) > 3) drag.moved = true
  scroller.value.scrollLeft = drag.scroll - dx
}
function onPointerUp() {
  drag = null
}

function setZoom(next: number, anchorX?: number) {
  const el = scroller.value
  const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next))
  if (!el || z === zoom.value) return
  const ax = anchorX ?? el.clientWidth / 2
  const imageX = (el.scrollLeft + ax) / scale.value
  zoom.value = z
  void nextTick(() => (el.scrollLeft = imageX * scale.value - ax))
}

function onWheel(e: WheelEvent) {
  // vertical wheel zooms; horizontal wheel/trackpad scrolls natively
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
  e.preventDefault()
  const rect = scroller.value!.getBoundingClientRect()
  setZoom(zoom.value * Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left)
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
      class="relative min-h-0 flex-1 cursor-grab touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain select-none active:cursor-grabbing"
      tabindex="0"
      aria-label="Panorama: drag or use the arrow keys to look around"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="onPointerUp"
      @wheel="onWheel"
    >
      <div
        class="relative"
        :style="{ width: `${displayWidth}px`, height: `${displayHeight + SCALE_BAR}px` }"
        @pointermove="onPointerMove"
        @pointerleave="pointer = null"
      >
        <img
          :src="result.image"
          :width="displayWidth"
          :height="displayHeight"
          alt="Panorama"
          draggable="false"
          class="block max-w-none"
          :style="{ width: `${displayWidth}px`, height: `${displayHeight}px` }"
        />

        <svg class="pointer-events-none absolute top-0 left-0 overflow-visible" :width="displayWidth" :height="displayHeight" aria-label="Summits">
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
        </svg>

        <!-- Azimuth scale -->
        <div class="absolute left-0 border-t border-line bg-subtle" :style="{ top: `${displayHeight}px`, width: `${displayWidth}px`, height: `${SCALE_BAR}px` }">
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

    <!-- Summit details -->
    <div
      v-if="tooltipPeak"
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
      <span v-else-if="result.draft" class="card px-2 py-1 text-xs text-ink-3">Draft</span>
      <button
        v-if="hiddenCount"
        type="button"
        class="btn btn-secondary px-2 py-1 text-xs"
        :aria-pressed="showHidden"
        :title="showHidden ? 'Hide the summits hidden by nearer terrain' : 'Also show the summits hidden by nearer terrain'"
        @click="showHidden = !showHidden"
      >
        <component :is="showHidden ? EyeOff : Eye" class="size-3.5" aria-hidden="true" />
        {{ showHidden ? 'Visible only' : `Hidden (${hiddenCount})` }}
      </button>
      <div class="flex">
        <button type="button" class="btn btn-secondary rounded-r-none px-2 py-1" aria-label="Zoom out" :disabled="zoom <= ZOOM_MIN" @click="setZoom(zoom / 1.4)">
          <Minus class="size-3.5" />
        </button>
        <button type="button" class="btn btn-secondary -ml-px rounded-l-none px-2 py-1" aria-label="Zoom in" :disabled="zoom >= ZOOM_MAX" @click="setZoom(zoom * 1.4)">
          <Plus class="size-3.5" />
        </button>
      </div>
      <button type="button" class="btn btn-primary px-2.5 py-1 text-xs" :disabled="loading || result.draft" @click="emit('download')">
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
.panorama-label-ele {
  fill: #45474c;
  font-size: 10px;
}
</style>
