/** Pause that ends a wheel gesture, momentum included (macOS keeps sending events for a while after the swipe). */
const GESTURE_GAP_MS = 300

let owner: string | null = null
let last = 0

/**
 * Wheel latching between areas side by side (the map and the panorama strip): a gesture belongs to the area it began
 * over, so its tail doesn't zoom the other one when the pointer crosses the border. Returns whether `area` may
 * handle this event; the gesture is extended either way.
 */
export function claimWheel(area: string, now = performance.now()): boolean {
  const ongoing = owner !== null && now - last < GESTURE_GAP_MS
  last = now
  if (ongoing && owner !== area) return false
  owner = area
  return true
}
