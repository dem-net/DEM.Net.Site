/**
 * Paddle.js (Paddle Billing v2): the checkout overlay and localized price previews. The script is loaded on first use
 * only, from Paddle's CDN (allowed in the CSP, see vite.config.ts), and initialized once with the client-side token
 * that GET api/billing/plans gives. Paddle is the merchant of record: card details never reach this site or the API.
 */

const SCRIPT_URL = 'https://cdn.paddle.com/paddle/v2/paddle.js'

export interface PaddleCheckoutEvent {
  name?: string
}

interface PaddleJs {
  Environment: { set(environment: 'sandbox' | 'production'): void }
  Initialize(options: { token: string; eventCallback?: (event: PaddleCheckoutEvent) => void }): void
  Checkout: {
    open(options: {
      items: { priceId: string; quantity: number }[]
      customer?: { email: string }
      customData?: Record<string, string>
      settings?: { displayMode?: 'overlay'; theme?: 'light' | 'dark'; locale?: string; allowLogout?: boolean }
    }): void
  }
  PricePreview(options: { items: { priceId: string; quantity: number }[] }): Promise<PricePreviewResult>
}

interface PricePreviewResult {
  data?: { details?: { lineItems?: { price?: { id?: string }; formattedTotals?: { total?: string } }[] } }
}

declare global {
  interface Window {
    Paddle?: PaddleJs
  }
}

let loading: Promise<PaddleJs> | null = null
let initializedWith: string | null = null
const listeners = new Set<(event: PaddleCheckoutEvent) => void>()

function loadScript(): Promise<PaddleJs> {
  if (window.Paddle) return Promise.resolve(window.Paddle)
  loading ??= new Promise<PaddleJs>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.Paddle ? resolve(window.Paddle) : reject(new Error('Paddle did not load.')))
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new Error('The payment service could not be reached. Check your connection or content blocker, and try again.'))
    }
    document.head.appendChild(script)
  })
  return loading
}

/** Paddle.js, loaded and initialized for this environment and token. */
export async function usePaddle(environment: 'sandbox' | 'production', token: string): Promise<PaddleJs> {
  const paddle = await loadScript()
  if (initializedWith !== token) {
    if (initializedWith !== null) throw new Error('Paddle is already set up with another token: reload the page.')
    if (environment === 'sandbox') paddle.Environment.set('sandbox')
    paddle.Initialize({ token, eventCallback: (event) => listeners.forEach((l) => l(event)) })
    initializedWith = token
  }
  return paddle
}

/** Calls `listener` with every checkout event (checkout.completed, checkout.closed, …); returns the unsubscribe. */
export function onPaddleEvent(listener: (event: PaddleCheckoutEvent) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Localized prices ("€10.89 incl. tax" as Paddle formats it), by price id; missing ones are left out. */
export async function previewPrices(paddle: PaddleJs, priceIds: string[]): Promise<Record<string, string>> {
  if (!priceIds.length) return {}
  const result = await paddle.PricePreview({ items: priceIds.map((priceId) => ({ priceId, quantity: 1 })) })
  const prices: Record<string, string> = {}
  for (const item of result.data?.details?.lineItems ?? []) {
    if (item.price?.id && item.formattedTotals?.total) prices[item.price.id] = item.formattedTotals.total
  }
  return prices
}
