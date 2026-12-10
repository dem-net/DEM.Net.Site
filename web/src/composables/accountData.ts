import type {
  AccountSession,
  AccountStatus,
  AdminPlan,
  AdminPlanRequest,
  AdminUser,
  AdminUserChange,
  BillingPlans,
  DailyUsageRow,
  GenerationThrottle,
  Quota,
  RateLimit,
  Subscription,
  UsageAudience,
  UsageBucket,
} from '@/api/types'

// Pure helpers for the account and admin pages (no Vue, no browser APIs: unit-tested).

/** A stored session, or null when the stored text is absent, malformed or expired. */
export function parseStoredSession(raw: string | null, now: number): AccountSession | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<AccountSession>
    if (typeof v.session !== 'string' || !v.session || typeof v.expiresAt !== 'string') return null
    const expires = Date.parse(v.expiresAt)
    return Number.isFinite(expires) && expires > now ? { session: v.session, expiresAt: v.expiresAt } : null
  } catch {
    return null
  }
}

/** Share of the quota used, 0–1 (0 without a quota). */
export function quotaShare(q: Quota): number {
  if (q.limit === null) return 0
  if (q.limit <= 0) return 1
  return Math.min(1, q.used / q.limit)
}

const integer = new Intl.NumberFormat('en')

export function formatCount(n: number): string {
  return integer.format(n)
}

/** "1,234 of 10,000", or "1,234" without a monthly quota. */
export function quotaText(q: Quota): string {
  return q.limit === null ? formatCount(q.used) : `${formatCount(q.used)} of ${formatCount(q.limit)}`
}

const RATE_LIMIT_LABELS: Record<string, string> = {
  point: 'Elevation at a point',
  line: 'Elevation along a line',
  points: 'Elevation of a list of points',
  intervisibility: 'Intervisibility',
  model: 'Model and texture requests',
  panorama: 'Panoramas',
}

/** What a rate limit policy covers, for users. */
export function rateLimitLabel(policy: string): string {
  return RATE_LIMIT_LABELS[policy] ?? policy
}

/** "second", "10 seconds", "minute", "5 minutes", "hour", … */
function windowText(seconds: number): string {
  const unit = (n: number, name: string) => (n === 1 ? name : `${formatCount(n)} ${name}s`)
  if (seconds >= 3600 && seconds % 3600 === 0) return unit(seconds / 3600, 'hour')
  if (seconds >= 60 && seconds % 60 === 0) return unit(seconds / 60, 'minute')
  return unit(Math.round(seconds * 10) / 10, 'second')
}

/** "3 per second", "30 per 10 seconds". */
export function rateLimitText(limit: Pick<RateLimit, 'permitLimit' | 'windowSeconds'>): string {
  return `${formatCount(limit.permitLimit)} per ${windowText(limit.windowSeconds)}`
}

/** "3/s", "30/10 s", "30/min", "5/h": a rate limit in a table cell. */
export function shortRateText(limit: Pick<RateLimit, 'permitLimit' | 'windowSeconds'>): string {
  const s = limit.windowSeconds
  const per = s === 1 ? 's' : s === 60 ? 'min' : s === 3600 ? 'h' : `${formatCount(Math.round(s * 10) / 10)} s`
  return `${formatCount(limit.permitLimit)}/${per}`
}

const ELEVATION_POLICIES = ['point', 'line', 'points', 'intervisibility']

/**
 * What limits a plan's elevation calls: its monthly quota ("1,000,000/month"), else its rate limits
 * ("point 3/s", …). "No quota" when an older API sends no rate limits.
 */
export function planElevationLimits(p: Pick<AdminPlan, 'monthlyElevation' | 'rateLimits'>): string[] {
  if (p.monthlyElevation !== null) return [`${formatCount(p.monthlyElevation)}/month`]
  const limits = p.rateLimits.filter((l) => ELEVATION_POLICIES.includes(l.policy))
  return limits.length ? limits.map((l) => `${l.policy} ${shortRateText(l)}`) : ['No quota']
}

/**
 * What limits a plan's generations: its monthly quota, else the generation throttle and the panorama limit
 * ("1/5 s", "panorama 30/10 s").
 */
export function planGenerationLimits(p: Pick<AdminPlan, 'monthlyGeneration' | 'rateLimits' | 'generationThrottle'>): string[] {
  if (p.monthlyGeneration !== null) return [`${formatCount(p.monthlyGeneration)}/month`]
  const lines = p.generationThrottle ? [shortRateText(p.generationThrottle)] : []
  const panorama = p.rateLimits.find((l) => l.policy === 'panorama')
  if (panorama) lines.push(`panorama ${shortRateText(panorama)}`)
  return lines.length ? lines : ['No quota']
}

/** "1 per 5 seconds, 1 at a time". */
export function generationThrottleText(t: GenerationThrottle): string {
  return `${rateLimitText(t)}, ${formatCount(t.concurrency)} at a time`
}

/** "Jun 2, 2026" (UTC) from an ISO date-time; '—' for null. */
export function formatDay(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** "Jun 2, 2026, 14:05 UTC" from an ISO date-time; '—' for null. */
export function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : `${d.toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' })} UTC`
}

/** yyyy-mm-dd (UTC) of a time. */
export function isoDay(t: number): string {
  return new Date(t).toISOString().slice(0, 10)
}

/** The `days` days ending today (UTC), both bounds included. */
export function lastDays(days: number, now: number): { from: string; to: string } {
  return { from: isoDay(now - (days - 1) * 86_400_000), to: isoDay(now) }
}

/** Every day from `from` to `to` (yyyy-mm-dd, both included). */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = []
  const end = Date.parse(`${to}T00:00:00Z`)
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end && out.length <= 366; t += 86_400_000) out.push(isoDay(t))
  return out
}

/** A `datetime-local` input value (yyyy-mm-ddThh:mm, local time) to ISO, or null when empty or invalid. */
export function localInputToIso(value: string): string | null {
  if (!value) return null
  const t = new Date(value).getTime()
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

/** Stacking order of the usage chart, and its labels. */
export const AUDIENCES: readonly UsageAudience[] = ['registered', 'site', 'other']

export const AUDIENCE_LABELS: Record<UsageAudience, string> = {
  registered: 'Registered',
  site: 'Anonymous, site',
  other: 'Anonymous, elsewhere',
}

export interface UsageSeries {
  days: string[]
  /** Served calls per audience, one value per day. */
  requests: Record<UsageAudience, number[]>
}

/** Served calls of one bucket per day and audience, with every day of the range (0 for days without calls). */
export function usageSeries(rows: readonly DailyUsageRow[], bucket: UsageBucket, from: string, to: string): UsageSeries {
  const days = dayRange(from, to)
  const index = new Map(days.map((d, i) => [d, i]))
  const requests = Object.fromEntries(AUDIENCES.map((a) => [a, days.map(() => 0)])) as Record<UsageAudience, number[]>
  for (const r of rows) {
    const i = index.get(r.day)
    if (r.bucket !== bucket || i === undefined || !requests[r.audience]) continue
    requests[r.audience][i]! += r.requests
  }
  return { days, requests }
}

export interface UsageTotals {
  requests: number
  rejectedRate: number
  rejectedQuota: number
  rejectedAuth: number
}

/** Totals of the period per bucket and audience. Clients aren't summed: the same client is counted on each day. */
export function usageTotals(rows: readonly DailyUsageRow[]): Map<string, UsageTotals> {
  const out = new Map<string, UsageTotals>()
  for (const r of rows) {
    const key = `${r.bucket}:${r.audience}`
    const t = out.get(key) ?? { requests: 0, rejectedRate: 0, rejectedQuota: 0, rejectedAuth: 0 }
    t.requests += r.requests
    t.rejectedRate += r.rejectedRate
    t.rejectedQuota += r.rejectedQuota
    t.rejectedAuth += r.rejectedAuth
    out.set(key, t)
  }
  return out
}

/** Plan ids the API accepts (lowercase letters, digits, dashes; not "anonymous"). */
export function validPlanId(id: string): boolean {
  return /^[a-z0-9-]{1,32}$/.test(id) && id !== 'anonymous'
}

/** A quota field's text: empty = no quota (null); otherwise a whole number ≥ 0, or undefined when invalid. */
export function parseQuotaInput(text: string): number | null | undefined {
  const t = text.trim().replace(/[,\s_]/g, '')
  if (!t) return null
  if (!/^\d+$/.test(t)) return undefined
  const n = Number(t)
  return Number.isSafeInteger(n) ? n : undefined
}

/** The admin's form for one user: planUntil as a `datetime-local` value ('' = no end). */
export interface UserForm {
  planId: string
  planUntil: string
  status: AccountStatus
  isAdmin: boolean
}

/** An ISO date-time as a `datetime-local` value (local time, to the minute); '' for null. */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function userForm(u: AdminUser): UserForm {
  return { planId: u.planId, planUntil: isoToLocalInput(u.planUntil), status: u.status, isAdmin: u.isAdmin }
}

/**
 * What the form changes, as the PATCH body: only the changed fields. planUntil always goes with planId (the API
 * sets both together; null = no end). Null when nothing changed.
 */
export function userChange(u: AdminUser, f: UserForm): AdminUserChange | null {
  const change: AdminUserChange = {}
  const before = userForm(u)
  if (f.planId !== before.planId || f.planUntil !== before.planUntil) {
    change.planId = f.planId
    change.planUntil = localInputToIso(f.planUntil)
  }
  if (f.status !== u.status) change.status = f.status
  if (f.isAdmin !== u.isAdmin) change.isAdmin = f.isAdmin
  return Object.keys(change).length ? change : null
}

/** The plan form: numbers as typed ('' = no quota, or the server's default). */
export interface PlanForm {
  id: string
  name: string
  monthlyElevation: string
  monthlyGeneration: string
  rateMultiplier: string
  generationWindowSeconds: string
  generationConcurrency: string
  /** pri_…; '' = not for sale */
  paddlePriceId: string
  active: boolean
}

const text = (n: number | null) => (n === null ? '' : String(n))

export function planForm(p: AdminPlan | null): PlanForm {
  return p
    ? {
        id: p.id,
        name: p.name,
        monthlyElevation: text(p.monthlyElevation),
        monthlyGeneration: text(p.monthlyGeneration),
        rateMultiplier: String(p.rateMultiplier),
        generationWindowSeconds: text(p.generationWindowSeconds),
        generationConcurrency: text(p.generationConcurrency),
        paddlePriceId: p.paddlePriceId ?? '',
        active: p.active,
      }
    : {
        id: '',
        name: '',
        monthlyElevation: '',
        monthlyGeneration: '',
        rateMultiplier: '1',
        generationWindowSeconds: '',
        generationConcurrency: '',
        paddlePriceId: '',
        active: true,
      }
}

/** The request for a plan form, or the first problem found (same rules as the API). */
export function planRequest(f: PlanForm): AdminPlanRequest | string {
  const id = f.id.trim()
  if (!validPlanId(id)) return 'Id: 1 to 32 lowercase letters, digits or dashes (not "anonymous").'
  const name = f.name.trim()
  if (!name || name.length > 60) return 'Name: 1 to 60 characters.'
  const monthlyElevation = parseQuotaInput(f.monthlyElevation)
  const monthlyGeneration = parseQuotaInput(f.monthlyGeneration)
  if (monthlyElevation === undefined || monthlyGeneration === undefined) return 'Monthly quotas: a whole number, or empty for no quota.'
  const rateMultiplier = Number(f.rateMultiplier)
  if (!(rateMultiplier > 0 && rateMultiplier <= 1000)) return 'Rate multiplier: more than 0, at most 1000.'
  const generationWindowSeconds = parseQuotaInput(f.generationWindowSeconds)
  if (generationWindowSeconds === undefined || (generationWindowSeconds !== null && (generationWindowSeconds < 1 || generationWindowSeconds > 3600)))
    return 'Generation window: 1 to 3600 seconds, or empty for the server default.'
  const generationConcurrency = parseQuotaInput(f.generationConcurrency)
  if (generationConcurrency === undefined || (generationConcurrency !== null && (generationConcurrency < 1 || generationConcurrency > 64)))
    return 'Concurrent generations: 1 to 64, or empty for the server default.'
  const paddlePriceId = f.paddlePriceId.trim() || null
  if (paddlePriceId !== null && (id === 'free' || !/^pri_[a-z0-9]{10,64}$/.test(paddlePriceId)))
    return 'Paddle price: a price id (pri_…), or empty when the plan is not for sale. Free is never sold.'
  return {
    id,
    name,
    monthlyElevation,
    monthlyGeneration,
    rateMultiplier,
    generationWindowSeconds,
    generationConcurrency,
    paddlePriceId,
    active: f.active,
  }
}

// ---------- Billing ----------

/** "€9.00": an amount in the currency's minor unit (cents), as Paddle sends it. */
export function formatMoney(amount: number, currency: string): string {
  try {
    const f = new Intl.NumberFormat('en', { style: 'currency', currency })
    return f.format(amount / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2))
  } catch {
    return `${formatCount(amount)} ${currency}`
  }
}

/** "month", "3 months", "year". */
export function billingCycleText(interval: string | null, frequency: number | null): string {
  if (!interval) return ''
  const n = frequency ?? 1
  return n === 1 ? interval : `${n} ${interval}s`
}

/** "€9.00 per month", or '' when the amount is unknown. */
export function subscriptionPriceText(s: Pick<Subscription, 'amount' | 'currency' | 'interval' | 'frequency'>): string {
  if (s.amount === null || !s.currency) return ''
  const cycle = billingCycleText(s.interval, s.frequency)
  return cycle ? `${formatMoney(s.amount, s.currency)} per ${cycle}` : formatMoney(s.amount, s.currency)
}

const SUBSCRIPTION_STATUS: Record<string, string> = {
  active: 'Active',
  trialing: 'Trial',
  past_due: 'Payment due',
  paused: 'Paused',
  canceled: 'Canceled',
}

export function subscriptionStatusText(status: string): string {
  return SUBSCRIPTION_STATUS[status] ?? status
}

/** Still billed, or may be again (paused): it must be canceled before the account can be deleted. Same rule as the API. */
export function subscriptionOngoing(s: Pick<Subscription, 'status' | 'endsAt'> | null): boolean {
  return !!s && s.status !== 'canceled' && s.endsAt === null
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']

/**
 * Paid plans can be bought from this page: Paddle is set up and, on the public site, in production. While the API
 * uses Paddle's sandbox (e.g. during Paddle's website review), the deployed site shows prices but no checkout, since
 * anyone could pay there with a test card; the checkout still opens on a local dev server.
 */
export function salesOpen(b: Pick<BillingPlans, 'checkout' | 'clientToken' | 'environment'>, hostname: string): boolean {
  if (!b.checkout || !b.clientToken) return false
  return b.environment === 'production' || LOCAL_HOSTS.includes(hostname)
}
