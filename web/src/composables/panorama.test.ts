import { describe, expect, it } from 'vitest'
import type { PanoramaPeak, PanoramaResult } from '@/api/types'
import {
  azimuthTicks,
  bearing,
  compassName,
  declutter,
  declutterPlaces,
  destination,
  formatDistance,
  normalizeAzimuth,
  panoramaFromQuery,
  panoramaToQuery,
  peakLabel,
  placeDescription,
  pointAt,
  viewCone,
} from './panorama'

const peak = (name: string, x: number, elevation: number, visible = true): PanoramaPeak => ({
  name,
  elevation,
  latitude: 45.8,
  longitude: 6.8,
  distance: 10_000,
  azimuth: 150,
  x,
  y: 100,
  visible,
})

const result = (over: Partial<PanoramaResult> = {}): PanoramaResult => ({
  image: 'data:image/jpeg;base64,AA==',
  width: 1600,
  height: 300,
  projection: { azimuthStart: 90, degreesPerPixel: 0.0625, angleTop: 18 },
  observer: { latitude: 45.9339, longitude: 6.8378, groundElevation: 2524, eyeElevation: 2526 },
  skylineAngles: Array(1600).fill(5),
  skylineDistances: Array(1600).fill(12_000),
  peaks: [],
  places: [],
  peaksAvailable: true,
  draft: false,
  attributions: [],
  ...over,
})

describe('geometry', () => {
  it('destination and bearing agree', () => {
    const [lon, lat] = destination(45.9, 6.9, 135, 50_000)
    expect(bearing(45.9, 6.9, lat, lon)).toBeCloseTo(135, 6)
  })

  it('normalizes azimuths', () => {
    expect(normalizeAzimuth(-10)).toBe(350)
    expect(normalizeAzimuth(370)).toBe(10)
  })

  it('names directions', () => {
    expect(compassName(0)).toBe('N')
    expect(compassName(150)).toBe('SSE')
    expect(compassName(359)).toBe('N')
  })

  it('draws a sector, or a disc for 360°', () => {
    const v = { lat: 45.9, lon: 6.9, azimuth: 0, fov: 90, distanceKm: 10, height: 2 }
    const sector = viewCone(v).geometry.coordinates[0]
    expect(sector[0]).toEqual([6.9, 45.9])
    expect(sector.at(-1)).toEqual(sector[0])
    const disc = viewCone({ ...v, fov: 360 }).geometry.coordinates[0]
    expect(disc[0]).not.toEqual([6.9, 45.9])
    expect(disc.at(-1)).toEqual(disc[0])
  })
})

describe('labels', () => {
  it('keeps the first name, shortened', () => {
    expect(peakLabel('Mont Blanc / Monte Bianco')).toBe('Mont Blanc')
    expect(peakLabel('A very long summit name that never ends', 10)).toBe('A very lo…')
  })

  it('formats distances', () => {
    expect(formatDistance(850)).toBe('850 m')
    expect(formatDistance(4250)).toBe('4.3 km')
    expect(formatDistance(114_000)).toBe('114 km')
  })

  it('keeps the highest of close summits, in left-to-right order', () => {
    const kept = declutter([peak('Low', 100, 3000), peak('High', 105, 4000), peak('Far', 300, 2000)], 1, 14)
    expect(kept.map((p) => p.name)).toEqual(['High', 'Far'])
    // zoomed in, both fit
    expect(declutter([peak('Low', 100, 3000), peak('High', 105, 4000)], 4, 14)).toHaveLength(2)
  })

  it('fits place names around the summit names, the largest places first', () => {
    const place = (name: string, x: number, population: number | null) => ({ name, x, population })
    const places = [place('Small', 200, 5000), place('Big', 205, 150_000), place('Under a summit', 102, 90_000), place('Unknown', 400, null)]
    expect(declutterPlaces(places, [100], 1, 14).map((p) => p.name)).toEqual(['Big', 'Unknown'])
    expect(declutterPlaces(places, [100], 8, 14).map((p) => p.name)).toEqual(['Under a summit', 'Small', 'Big', 'Unknown'])
  })

  it('describes places', () => {
    expect(placeDescription({ kind: 'city', population: 157477 })).toBe('City · 157,477 inhabitants')
    expect(placeDescription({ kind: 'town', population: null })).toBe('Town')
  })
})

describe('azimuth scale', () => {
  it('ticks with cardinal names', () => {
    const ticks = azimuthTicks(result(), 1, 70)
    // 70 px at 0.0625°/px = 4.4° → 5° steps from 90° to 190°
    expect(ticks[0]).toEqual({ x: 0, label: 'E', major: true })
    expect(ticks[1].label).toBe('95°')
    expect(ticks.find((t) => t.label === 'S')?.x).toBe(1440)
  })

  it('wraps past north', () => {
    const r = result({ projection: { azimuthStart: -45, degreesPerPixel: 0.1, angleTop: 10 }, width: 900 })
    expect(azimuthTicks(r, 1, 400).map((t) => t.label)).toEqual(['NW', 'N', 'NE'])
  })

  it('reads the direction under the pointer', () => {
    const p = pointAt(result(), 800, 160)
    expect(p.azimuth).toBe(140)
    expect(p.angle).toBe(8)
    expect(p.skylineDistance).toBe(12_000)
  })
})

describe('share link', () => {
  const view = { lat: 45.93391234, lon: 6.83781234, azimuth: 140, fov: 90, distanceKm: 100, height: 2 }
  const options = { textured: false, imageryProvider: 'MapBox-Satellite', textureQuality: 2 as const, highQuality: false, ridgeStrength: 0.5, ridgeSensitivity: 0.5, fullExtent: true, buildings: false, buildingsKm: 5, seaFloor: false, zFactor: 5, seaOpacity: 0.4 }

  it('writes only what differs from the defaults', () => {
    expect(panoramaToQuery(view, options)).toEqual({ vp: '45.93391,6.83781', az: '140' })
    expect(panoramaToQuery({ ...view, fov: 360, height: 30, distanceKm: 200 }, { ...options, textured: true, textureQuality: 3 })).toEqual({
      vp: '45.93391,6.83781',
      az: '140',
      fov: '360',
      h: '30',
      dist: '200',
      imagery: 'MapBox-Satellite',
      quality: '3',
    })
  })

  it('round trips', () => {
    const q = panoramaToQuery({ ...view, fov: 120, distanceKm: 50 }, { ...options, textured: true })
    expect(panoramaFromQuery(q)).toMatchObject({ lat: 45.93391, lon: 6.83781, azimuth: 140, fov: 120, distanceKm: 50, textured: true })
  })

  it('carries high quality and the ridge lines', () => {
    const q = panoramaToQuery(view, { ...options, highQuality: true, ridgeStrength: 0.8, ridgeSensitivity: 1 })
    expect(q).toMatchObject({ hq: '1', ridges: '0.8', ridgesens: '1' })
    expect(panoramaFromQuery(q)).toMatchObject({ highQuality: true, ridgeStrength: 0.8, ridgeSensitivity: 1 })
  })

  it('carries a compact frame, the full extent being the default', () => {
    expect(panoramaToQuery(view, options).compact).toBeUndefined()
    const q = panoramaToQuery(view, { ...options, fullExtent: false })
    expect(q.compact).toBe('1')
    expect(panoramaFromQuery(q).fullExtent).toBe(false)
    expect(panoramaFromQuery({ compact: 'yes' }).fullExtent).toBeUndefined()
  })

  it('carries the sea floor, its exaggeration and sea opacity; no imagery nor buildings with it', () => {
    expect(panoramaToQuery(view, { ...options, zFactor: 8 }).z).toBeUndefined()
    expect(panoramaToQuery(view, { ...options, seaFloor: true, textured: true, buildings: true })).toEqual({ vp: '45.93391,6.83781', az: '140', sea: '1' })
    const q = panoramaToQuery(view, { ...options, seaFloor: true, zFactor: 12.5, seaOpacity: 0 })
    expect(q).toMatchObject({ sea: '1', z: '12.5', seaop: '0' })
    expect(panoramaFromQuery(q)).toMatchObject({ seaFloor: true, zFactor: 12.5, seaOpacity: 0 })
    expect(panoramaFromQuery({ sea: '1', z: '50', seaop: '2' })).toEqual({ seaFloor: true })
    expect(panoramaFromQuery({ sea: 'yes', z: '0.5' })).toEqual({})
  })

  it('carries the buildings and their distance', () => {
    expect(panoramaToQuery(view, { ...options, buildingsKm: 8 }).bld).toBeUndefined()
    expect(panoramaToQuery(view, { ...options, buildings: true })).toMatchObject({ bld: '1' })
    expect(panoramaToQuery(view, { ...options, buildings: true }).bldkm).toBeUndefined()
    const q = panoramaToQuery(view, { ...options, buildings: true, buildingsKm: 2.5 })
    expect(q).toMatchObject({ bld: '1', bldkm: '2.5' })
    expect(panoramaFromQuery(q)).toMatchObject({ buildings: true, buildingsKm: 2.5 })
    expect(panoramaFromQuery({ bld: 'yes', bldkm: '40' })).toEqual({})
  })

  it('ignores invalid values', () => {
    expect(panoramaFromQuery({ vp: '95,6', az: 'x', fov: '500', h: '-3', dist: '0', imagery: '<script>', quality: '7', hq: 'yes', ridges: '2', ridgesens: '-1' })).toEqual({})
    expect(panoramaFromQuery({ az: '-90' })).toEqual({ azimuth: 270 })
  })
})
