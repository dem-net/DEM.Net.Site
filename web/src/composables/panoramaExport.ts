import type { PanoramaResult } from '@/api/types'
import { azimuthTicks, compassName, declutter, normalizeAzimuth, peakLabel } from './panorama'

const SCALE_BAR = 26
const CREDITS = 22
const LABEL_ANGLE = (-50 * Math.PI) / 180

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('The panorama image could not be loaded.'))
    img.src = src
  })
}

/**
 * The panorama as a JPEG file: the image at full size, the labels of the visible summits, the azimuth scale
 * and the credits. The image is a data URL, so the canvas is never tainted.
 */
export async function exportPanorama(r: PanoramaResult, fileName: string): Promise<void> {
  const img = await loadImage(r.image)
  const canvas = document.createElement('canvas')
  canvas.width = r.width
  canvas.height = r.height + SCALE_BAR + CREDITS
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available.')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0)

  // Summits: leader lines up to a common baseline, names at an angle
  const peaks = declutter(r.peaks.filter((p) => p.visible), 1, 16)
  if (peaks.length) {
    const baseline = Math.max(14, Math.min(...peaks.map((p) => p.y)) - 26)
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(28, 29, 31, 0.75)'
    ctx.font = '12px system-ui, -apple-system, "Segoe UI", sans-serif'
    for (const p of peaks) {
      ctx.beginPath()
      ctx.moveTo(p.x + 0.5, p.y - 3)
      ctx.lineTo(p.x + 0.5, baseline)
      ctx.stroke()

      ctx.save()
      ctx.translate(p.x + 2, baseline - 2)
      ctx.rotate(LABEL_ANGLE)
      const text = `${peakLabel(p.name)} ${Math.round(p.elevation)}`
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.strokeText(text, 0, 0)
      ctx.fillStyle = '#1c1d1f'
      ctx.fillText(text, 0, 0)
      ctx.restore()
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(28, 29, 31, 0.75)'
    }
  }

  // Azimuth scale
  const top = r.height
  ctx.fillStyle = '#f6f5f2'
  ctx.fillRect(0, top, canvas.width, SCALE_BAR)
  ctx.fillStyle = '#45474c'
  ctx.strokeStyle = '#75777d'
  ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  for (const t of azimuthTicks(r, 1, 80)) {
    ctx.beginPath()
    ctx.moveTo(t.x + 0.5, top)
    ctx.lineTo(t.x + 0.5, top + (t.major ? 8 : 5))
    ctx.stroke()
    ctx.fillText(t.label, Math.min(canvas.width - 12, Math.max(12, t.x)), top + 20)
  }

  // Credits
  ctx.textAlign = 'left'
  ctx.fillStyle = '#75777d'
  const centre = normalizeAzimuth(r.projection.azimuthStart + (r.width / 2) * r.projection.degreesPerPixel)
  const credits = [
    `${r.observer.latitude.toFixed(5)}, ${r.observer.longitude.toFixed(5)} · ${Math.round(r.observer.groundElevation)} m · looking ${compassName(centre)} (${Math.round(centre)}°)`,
    ...r.attributions.filter((a) => a.subject !== 'Generator').map((a) => a.text),
    'elevationapi.com',
  ].join('  ·  ')
  ctx.fillText(credits, 8, canvas.height - 7, canvas.width - 16)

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
