import { Marker, type GeoJSONSource, type Map as MlMap, type MapLayerMouseEvent } from 'maplibre-gl'
import type { PanoramaPeak, PanoramaView } from '@/api/types'
import { bearing, destination, viewCone } from '@/composables/panorama'

const CONE = 'panorama-cone'
const PEAKS = 'panorama-peaks'
/** Screen distance of the direction handle from the viewpoint. */
const HANDLE_PX = 110

function cssColor(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback
}

function dot(className: string, label: string): HTMLElement {
  const el = document.createElement('div')
  el.className = className
  el.setAttribute('aria-label', label)
  el.title = label
  return el
}

export interface ViewpointLayer {
  /** Shows the viewpoint, cone and handle for this view (null hides them). */
  update(view: PanoramaView | null): void
  /** Visible summits as dots; `highlight` is the index in `peaks` of the one to emphasize. */
  setPeaks(peaks: readonly PanoramaPeak[], highlight?: number | null): void
  destroy(): void
}

/**
 * The panorama's viewpoint on the map: a draggable marker, the view cone out to the panorama's distance, a
 * draggable handle setting the azimuth (always a fixed screen distance away, whatever the zoom) and the visible
 * summits. Plain MapLibre markers and layers: terra-draw only draws one shape at a time.
 */
export function createViewpointLayer(
  map: MlMap,
  on: {
    move: (lat: number, lon: number) => void
    azimuth: (azimuth: number) => void
    /** Drag of the handle or of the viewpoint in progress. */
    dragging?: (active: boolean) => void
    peakClick?: (index: number) => void
  },
): ViewpointLayer {
  const accent = cssColor('--c-accent', '#2f6f4f')
  let view: PanoramaView | null = null
  let peakCount = 0
  let highlighted: number | null = null
  let turning = false
  /** Markers on the map: Marker.addTo() removes a marker first, which would end a drag in progress. */
  let shown = false

  map.addSource(CONE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({ id: `${CONE}-fill`, type: 'fill', source: CONE, filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': accent, 'fill-opacity': 0.1 } })
  map.addLayer({
    id: `${CONE}-line`,
    type: 'line',
    source: CONE,
    paint: { 'line-color': accent, 'line-width': ['case', ['==', ['get', 'kind'], 'axis'], 2, 1.2], 'line-dasharray': [2, 1.5] },
  })
  map.addSource(PEAKS, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({
    id: PEAKS,
    type: 'circle',
    source: PEAKS,
    paint: {
      'circle-radius': ['case', ['boolean', ['feature-state', 'highlight'], false], 7, 3.5],
      'circle-color': ['case', ['boolean', ['feature-state', 'highlight'], false], '#d97706', '#ffffff'],
      'circle-stroke-color': '#1c1d1f',
      'circle-stroke-width': 1.2,
    },
  })

  const viewpoint = new Marker({ element: dot('panorama-viewpoint', 'Viewpoint: drag to move'), draggable: true })
  const handle = new Marker({ element: dot('panorama-handle', 'Direction: drag to turn'), draggable: true })

  viewpoint.on('dragstart', () => on.dragging?.(true))
  viewpoint.on('drag', () => {
    const p = viewpoint.getLngLat()
    on.move(p.lat, p.lng)
  })
  viewpoint.on('dragend', () => on.dragging?.(false))

  handle.on('dragstart', () => {
    turning = true
    on.dragging?.(true)
  })
  handle.on('drag', () => {
    if (!view) return
    const p = handle.getLngLat()
    on.azimuth(Math.round(bearing(view.lat, view.lon, p.lat, p.lng) * 10) / 10)
  })
  handle.on('dragend', () => {
    turning = false
    on.dragging?.(false)
    placeHandle() // back to its screen distance
  })

  function handleMeters(): number {
    if (!view) return 0
    const metersPerPixel = (40075016.686 * Math.cos((view.lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom())
    return Math.min(view.distanceKm * 1000, HANDLE_PX * metersPerPixel)
  }

  function placeHandle() {
    if (!view || turning) return
    handle.setLngLat(destination(view.lat, view.lon, view.azimuth, handleMeters()))
  }

  map.on('zoom', placeHandle)

  const onPeakClick = (e: MapLayerMouseEvent) => {
    const id = e.features?.[0]?.id
    if (typeof id === 'number') on.peakClick?.(id)
  }
  const pointer = () => (map.getCanvas().style.cursor = 'pointer')
  const noPointer = () => (map.getCanvas().style.cursor = '')
  map.on('click', PEAKS, onPeakClick)
  map.on('mouseenter', PEAKS, pointer)
  map.on('mouseleave', PEAKS, noPointer)

  function update(v: PanoramaView | null) {
    view = v
    const source = map.getSource<GeoJSONSource>(CONE)
    if (!v) {
      source?.setData({ type: 'FeatureCollection', features: [] })
      viewpoint.remove()
      handle.remove()
      shown = false
      return
    }
    const axis: GeoJSON.Feature<GeoJSON.LineString> = {
      type: 'Feature',
      properties: { kind: 'axis' },
      geometry: { type: 'LineString', coordinates: [[v.lon, v.lat], destination(v.lat, v.lon, v.azimuth, v.distanceKm * 1000)] },
    }
    source?.setData({ type: 'FeatureCollection', features: [viewCone(v), axis] })
    viewpoint.setLngLat([v.lon, v.lat])
    placeHandle()
    if (!shown) {
      viewpoint.addTo(map)
      handle.addTo(map)
      shown = true
    }
  }

  function setPeaks(peaks: readonly PanoramaPeak[], highlight: number | null = null) {
    if (highlighted !== null && highlighted < peakCount) map.setFeatureState({ source: PEAKS, id: highlighted }, { highlight: false })
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: peaks.map((p, i) => ({
        type: 'Feature',
        id: i,
        properties: { name: p.name, visible: p.visible },
        geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] },
      })),
    }
    map.getSource<GeoJSONSource>(PEAKS)?.setData(data)
    peakCount = peaks.length
    highlighted = highlight
    if (highlight !== null && highlight < peaks.length) map.setFeatureState({ source: PEAKS, id: highlight }, { highlight: true })
  }

  function destroy() {
    map.off('zoom', placeHandle)
    map.off('click', PEAKS, onPeakClick)
    map.off('mouseenter', PEAKS, pointer)
    map.off('mouseleave', PEAKS, noPointer)
    viewpoint.remove()
    handle.remove()
    for (const id of [PEAKS, `${CONE}-line`, `${CONE}-fill`]) if (map.getLayer(id)) map.removeLayer(id)
    for (const id of [PEAKS, CONE]) if (map.getSource(id)) map.removeSource(id)
  }

  return { update, setPeaks, destroy }
}
