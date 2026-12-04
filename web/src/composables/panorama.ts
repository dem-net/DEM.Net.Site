import type { LocationQuery } from 'vue-router'
import type { PanoramaOptions, PanoramaPeak, PanoramaResult, PanoramaView } from '@/api/types'

/**
 * Pure helpers of the Panorama page: geometry on the sphere, the view cone drawn on the map, peak labels,
 * the azimuth scale and the share link.
 *
 * Share link keys: vp=lat,lon (the viewpoint, kept in the address bar like ?bbox=), az (azimuth),
 * fov, h (eye height), dist (km), imagery (textured with this imagery), quality (1–3, imagery detail),
 * hq (1: high quality), ridges (ridge line strength, 0–1), ridgesens (ridge line sensitivity, 0–1),
 * compact (1: a compact strip, not down to the valley below), bld (1: 3D buildings), bldkm (their distance),
 * sea (1: the sea floor), z (its vertical exaggeration, 1–20), seaop (its sea opacity, 0–1).
 */

export const PANORAMA_DEFAULTS = { azimuth: 180, fov: 90, distanceKm: 100, height: 2 } as const
export const PANORAMA_LIMITS = {
  fov: [10, 360],
  distanceKm: [5, 200],
  height: [0, 500],
  buildingsKm: [0.5, 15],
  zFactor: [1, 20],
  seaOpacity: [0, 1],
} as const

/** How far buildings are drawn by default, km (the API's default). */
export const PANORAMA_BUILDINGS_KM = 5

/** Ridge lines as the API draws them by default. */
export const PANORAMA_RIDGES = { strength: 0.5, sensitivity: 0.5 } as const

/** Sea floor view: the dataset (sent as `dataset`), and the defaults of its options. */
export const PANORAMA_SEA = { dataset: 'GEBCO_2026', zFactor: 5, seaOpacity: 0.4 } as const

/** Satellite imagery without labels reads best on a panorama. */
export const PANORAMA_IMAGERY = 'MapBox-Satellite'

const EARTH_RADIUS = 6371008.8
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export function normalizeAzimuth(a: number): number {
  const d = a % 360
  return d < 0 ? d + 360 : d
}

/** Great circle destination: [lon, lat]. */
export function destination(lat: number, lon: number, azimuth: number, meters: number): [number, number] {
  const φ1 = rad(lat)
  const θ = rad(azimuth)
  const δ = meters / EARTH_RADIUS
  const sinφ2 = Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ)
  const φ2 = Math.asin(sinφ2)
  const λ2 = rad(lon) + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * sinφ2)
  return [((deg(λ2) + 540) % 360) - 180, deg(φ2)]
}

/** Initial great circle bearing, degrees [0, 360). */
export function bearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const φ1 = rad(lat1)
  const φ2 = rad(lat2)
  const dλ = rad(lon2 - lon1)
  const y = Math.sin(dλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ)
  return normalizeAzimuth(deg(Math.atan2(y, x)))
}

/** The sector seen by the panorama, out to its distance (a disc for 360°). */
export function viewCone(v: PanoramaView): GeoJSON.Feature<GeoJSON.Polygon> {
  const radius = v.distanceKm * 1000
  const steps = Math.max(8, Math.ceil(v.fov / 3))
  const ring: [number, number][] = []
  const full = v.fov >= 360
  if (!full) ring.push([v.lon, v.lat])
  for (let i = 0; i <= steps; i++) {
    ring.push(destination(v.lat, v.lon, v.azimuth - v.fov / 2 + (v.fov * i) / steps, radius))
  }
  ring.push(ring[0])
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

/** "SSE" for 150°. */
export function compassName(azimuth: number): string {
  return COMPASS[Math.round(normalizeAzimuth(azimuth) / 22.5) % 16]
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} km`
}

/** OSM names in several languages ("Mont Blanc / Monte Bianco"): the first one, shortened. */
export function peakLabel(name: string, max = 28): string {
  const first = name.split(' / ')[0].trim()
  return first.length > max ? `${first.slice(0, max - 1)}…` : first
}

/**
 * Labels that fit: the highest summits first, each label needing `gap` screen pixels from the ones already
 * kept. Returns the kept peaks in left-to-right order.
 */
export function declutter(peaks: readonly PanoramaPeak[], scale: number, gap = 14): PanoramaPeak[] {
  const kept: PanoramaPeak[] = []
  const xs: number[] = []
  for (const p of [...peaks].sort((a, b) => b.elevation - a.elevation)) {
    const x = p.x * scale
    if (xs.some((k) => Math.abs(k - x) < gap)) continue
    xs.push(x)
    kept.push(p)
  }
  return kept.sort((a, b) => a.x - b.x)
}

/**
 * Place labels in the room the summit labels leave: the largest places first, each needing `gap` screen pixels
 * from the summits already labelled (`taken`, image pixels) and from the places kept. Left-to-right order.
 */
export function declutterPlaces<T extends { x: number; population: number | null }>(places: readonly T[], taken: readonly number[], scale: number, gap = 14): T[] {
  const xs = taken.map((x) => x * scale)
  const kept: T[] = []
  for (const p of [...places].sort((a, b) => (b.population ?? 0) - (a.population ?? 0))) {
    const x = p.x * scale
    if (xs.some((k) => Math.abs(k - x) < gap)) continue
    xs.push(x)
    kept.push(p)
  }
  return kept.sort((a, b) => a.x - b.x)
}

/** "City · 157 477 inhabitants" / "Town" for a tooltip. */
export function placeDescription(p: { kind: 'city' | 'town'; population: number | null }): string {
  const kind = p.kind === 'city' ? 'City' : 'Town'
  return p.population ? `${kind} · ${p.population.toLocaleString('en-US')} inhabitants` : kind
}

export interface AzimuthTick {
  /** Image pixels. */
  x: number
  label: string
  major: boolean
}

/** Ticks of the azimuth scale: a step giving about `spacing` screen pixels between them, cardinal names on the majors. */
export function azimuthTicks(r: Pick<PanoramaResult, 'width' | 'projection'>, scale: number, spacing = 70): AzimuthTick[] {
  const { azimuthStart, degreesPerPixel } = r.projection
  const target = (spacing / scale) * degreesPerPixel
  const step = [1, 2, 5, 10, 15, 30, 45, 90].find((s) => s >= target) ?? 90
  const ticks: AzimuthTick[] = []
  const end = azimuthStart + r.width * degreesPerPixel
  for (let a = Math.ceil(azimuthStart / step) * step; a <= end + 1e-9; a += step) {
    const n = normalizeAzimuth(a)
    const cardinal = n % 45 === 0
    ticks.push({ x: (a - azimuthStart) / degreesPerPixel, label: cardinal ? compassName(n) : `${Math.round(n)}°`, major: cardinal })
  }
  return ticks
}

/** Direction under an image pixel, and the skyline of that column. */
export function pointAt(r: PanoramaResult, x: number, y: number) {
  const column = Math.min(r.width - 1, Math.max(0, Math.floor(x)))
  return {
    azimuth: normalizeAzimuth(r.projection.azimuthStart + x * r.projection.degreesPerPixel),
    angle: r.projection.angleTop - y * r.projection.degreesPerPixel,
    skylineAngle: r.skylineAngles[column],
    skylineDistance: r.skylineDistances[column],
  }
}

// --- Share link ---

type Query = Record<string, string>

function first(q: LocationQuery, key: string): string | null {
  const v = q[key]
  const s = Array.isArray(v) ? v[0] : v
  return typeof s === 'string' && s.length > 0 && s.length <= 200 ? s : null
}

const NAME = /^[\w .()-]{1,100}$/
const round = (n: number, digits: number) => +n.toFixed(digits)

/** Keys applied once then removed from the address bar (vp and az stay). */
export const PANORAMA_LINK_KEYS = ['fov', 'h', 'dist', 'imagery', 'quality', 'hq', 'ridges', 'ridgesens', 'compact', 'bld', 'bldkm', 'sea', 'z', 'seaop'] as const

export function viewpointToParam(lat: number, lon: number): string {
  return `${round(lat, 5)},${round(lon, 5)}`
}

export function parseViewpoint(s: string | null): { lat: number; lon: number } | null {
  if (!s) return null
  const n = s.split(',').map(Number)
  if (n.length !== 2 || n.some((x) => !Number.isFinite(x))) return null
  const [lat, lon] = n
  if (Math.abs(lat) > 84 || Math.abs(lon) > 180) return null
  return { lat, lon }
}

export function panoramaToQuery(v: PanoramaView, o: PanoramaOptions): Query {
  const d = PANORAMA_DEFAULTS
  const q: Query = { vp: viewpointToParam(v.lat, v.lon), az: String(round(v.azimuth, 1)) }
  if (v.fov !== d.fov) q.fov = String(round(v.fov, 1))
  if (v.height !== d.height) q.h = String(round(v.height, 1))
  if (v.distanceKm !== d.distanceKm) q.dist = String(round(v.distanceKm, 1))
  if (o.seaFloor) {
    q.sea = '1'
    if (o.zFactor !== PANORAMA_SEA.zFactor) q.z = String(round(o.zFactor, 1))
    if (o.seaOpacity !== PANORAMA_SEA.seaOpacity) q.seaop = String(round(o.seaOpacity, 2))
  } else if (o.textured) {
    q.imagery = o.imageryProvider
    if (o.textureQuality !== 2) q.quality = String(o.textureQuality)
  }
  if (o.highQuality) q.hq = '1'
  if (o.ridgeStrength !== PANORAMA_RIDGES.strength) q.ridges = String(round(o.ridgeStrength, 2))
  if (o.ridgeSensitivity !== PANORAMA_RIDGES.sensitivity) q.ridgesens = String(round(o.ridgeSensitivity, 2))
  if (!o.fullExtent) q.compact = '1'
  if (o.buildings && !o.seaFloor) {
    q.bld = '1'
    if (o.buildingsKm !== PANORAMA_BUILDINGS_KM) q.bldkm = String(round(o.buildingsKm, 1))
  }
  return q
}

const inRange = (n: number, [min, max]: readonly [number, number]) => Number.isFinite(n) && n >= min && n <= max

/** Values from a link, validated; the imagery name is checked against the catalog by the page. */
export function panoramaFromQuery(q: LocationQuery): Partial<PanoramaView> & Partial<PanoramaOptions> {
  const out: Partial<PanoramaView> & Partial<PanoramaOptions> = {}
  const vp = parseViewpoint(first(q, 'vp'))
  if (vp) Object.assign(out, vp)
  const az = Number(first(q, 'az'))
  if (first(q, 'az') && Number.isFinite(az) && Math.abs(az) <= 720) out.azimuth = normalizeAzimuth(az)
  const fov = Number(first(q, 'fov'))
  if (first(q, 'fov') && inRange(fov, PANORAMA_LIMITS.fov)) out.fov = fov
  const h = Number(first(q, 'h'))
  if (first(q, 'h') && inRange(h, PANORAMA_LIMITS.height)) out.height = h
  const dist = Number(first(q, 'dist'))
  if (first(q, 'dist') && inRange(dist, PANORAMA_LIMITS.distanceKm)) out.distanceKm = dist
  const imagery = first(q, 'imagery')
  if (imagery && NAME.test(imagery)) {
    out.textured = true
    out.imageryProvider = imagery
  }
  const quality = Number(first(q, 'quality'))
  if (quality === 1 || quality === 2 || quality === 3) out.textureQuality = quality
  if (first(q, 'hq') === '1') out.highQuality = true
  const ridges = Number(first(q, 'ridges'))
  if (first(q, 'ridges') && inRange(ridges, [0, 1])) out.ridgeStrength = ridges
  const ridgeSensitivity = Number(first(q, 'ridgesens'))
  if (first(q, 'ridgesens') && inRange(ridgeSensitivity, [0, 1])) out.ridgeSensitivity = ridgeSensitivity
  if (first(q, 'compact') === '1') out.fullExtent = false
  if (first(q, 'bld') === '1') out.buildings = true
  const buildingsKm = Number(first(q, 'bldkm'))
  if (first(q, 'bldkm') && inRange(buildingsKm, PANORAMA_LIMITS.buildingsKm)) out.buildingsKm = buildingsKm
  if (first(q, 'sea') === '1') out.seaFloor = true
  const z = Number(first(q, 'z'))
  if (first(q, 'z') && inRange(z, PANORAMA_LIMITS.zFactor)) out.zFactor = z
  const seaOpacity = Number(first(q, 'seaop'))
  if (first(q, 'seaop') && inRange(seaOpacity, PANORAMA_LIMITS.seaOpacity)) out.seaOpacity = seaOpacity
  return out
}
