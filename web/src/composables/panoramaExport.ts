import type { PanoramaResult } from '@/api/types'
import { azimuthTicks, compassName, declutter, declutterPlaces, normalizeAzimuth, peakLabel } from './panorama'

const SCALE_BAR = 26
const CREDITS = 22
const LABEL_ANGLE = (-50 * Math.PI) / 180
const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", sans-serif'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('The panorama image could not be loaded.'))
    img.src = src
  })
}

/**
 * The panorama as a JPEG file: the image at full size, the labels of the visible summits (and of the cities and
 * towns, unless `places` is false), with room above the image when they need it, the azimuth scale and the credits. The image is a data URL, so the canvas is never tainted.
 * Labels, scale and credits are sized for a standard render: twice as large on a high quality one (twice the pixels).
 */
export async function exportPanorama(r: PanoramaResult, fileName: string, options: { places?: boolean } = {}): Promise<void> {
  const img = await loadImage(r.image)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available.')
  const k = r.highQuality ? 2 : 1
  const labelFont = `${12 * k}px ${FONT_FAMILY}`
  const scaleBar = SCALE_BAR * k
  const credits = CREDITS * k

  // Labels: the visible summits, then the visible cities and towns in the room they leave
  const peaks = declutter(r.peaks.filter((p) => p.visible), 1 / k, 16)
  const places = options.places === false ? [] : declutterPlaces(r.places.filter((p) => p.visible), peaks.map((p) => p.x), 1 / k, 16)
  const labels = [
    ...peaks.map((p) => ({ x: p.x, y: p.y, text: `${peakLabel(p.name)} ${Math.round(p.elevation)}`, place: false })),
    ...places.map((p) => ({ x: p.x, y: p.y, text: peakLabel(p.name), place: true })),
  ]
  const baseline = labels.length ? Math.max(14 * k, Math.min(...labels.map((l) => l.y)) - 26 * k) : 0
  // room above the image when the rotated names would go past its top
  ctx.font = labelFont
  const room = labels.length ? Math.ceil(Math.max(...labels.map((l) => ctx.measureText(l.text).width)) * Math.sin(-LABEL_ANGLE)) + 10 * k : 0
  const headroom = Math.max(0, room - baseline)

  canvas.width = r.width
  canvas.height = headroom + r.height + scaleBar + credits
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, headroom)
  if (headroom) {
    // the room takes the colour of the sky at the top of the image
    const [red, green, blue] = ctx.getImageData(Math.floor(r.width / 2), headroom, 1, 1).data
    ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`
    ctx.fillRect(0, 0, canvas.width, headroom)
  }

  // Leader lines up to a common baseline, names at an angle
  const line = headroom + baseline
  for (const l of labels) {
    ctx.lineWidth = k
    ctx.strokeStyle = l.place ? 'rgba(30, 58, 138, 0.75)' : 'rgba(28, 29, 31, 0.75)'
    ctx.setLineDash(l.place ? [4 * k, 2 * k] : [])
    ctx.beginPath()
    ctx.moveTo(l.x + 0.5 * k, headroom + l.y - 3 * k)
    ctx.lineTo(l.x + 0.5 * k, line)
    ctx.stroke()
    ctx.setLineDash([])
    if (l.place) {
      ctx.fillStyle = '#1e3a8a'
      ctx.fillRect(l.x - 2.5 * k, headroom + l.y - 2.5 * k, 5 * k, 5 * k)
    }

    ctx.save()
    ctx.translate(l.x + 2 * k, line - 2 * k)
    ctx.rotate(LABEL_ANGLE)
    ctx.font = l.place ? `italic ${labelFont}` : labelFont
    ctx.lineWidth = 3 * k
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.strokeText(l.text, 0, 0)
    ctx.fillStyle = l.place ? '#1e3a8a' : '#1c1d1f'
    ctx.fillText(l.text, 0, 0)
    ctx.restore()
  }

  // Azimuth scale
  const top = headroom + r.height
  ctx.fillStyle = '#f6f5f2'
  ctx.fillRect(0, top, canvas.width, scaleBar)
  ctx.fillStyle = '#45474c'
  ctx.strokeStyle = '#75777d'
  ctx.lineWidth = k
  ctx.font = `${11 * k}px ${FONT_FAMILY}`
  ctx.textAlign = 'center'
  for (const t of azimuthTicks(r, 1 / k, 80)) {
    ctx.beginPath()
    ctx.moveTo(t.x + 0.5 * k, top)
    ctx.lineTo(t.x + 0.5 * k, top + (t.major ? 8 : 5) * k)
    ctx.stroke()
    ctx.fillText(t.label, Math.min(canvas.width - 12 * k, Math.max(12 * k, t.x)), top + 20 * k)
  }

  // Credits
  ctx.textAlign = 'left'
  ctx.fillStyle = '#75777d'
  const centre = normalizeAzimuth(r.projection.azimuthStart + (r.width / 2) * r.projection.degreesPerPixel)
  const creditLine = [
    `${r.observer.latitude.toFixed(5)}, ${r.observer.longitude.toFixed(5)} · ${r.observer.groundElevation < 0 ? 'sea floor ' : ''}${Math.round(r.observer.groundElevation)} m · looking ${compassName(centre)} (${Math.round(centre)}°)`,
    ...r.attributions.filter((a) => a.subject !== 'Generator').map((a) => a.text),
    'elevationapi.com',
  ].join('  ·  ')
  ctx.fillText(creditLine, 8 * k, canvas.height - 7 * k, canvas.width - 16 * k)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  if (!blob) throw new Error('The image could not be created.')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
