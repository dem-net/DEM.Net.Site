import { describe, expect, it } from 'vitest'
import type { AdminUser, DailyUsageRow } from '@/api/types'
import {
  dayRange,
  formatMoney,
  generationThrottleText,
  lastDays,
  parseQuotaInput,
  parseStoredSession,
  planElevationLimits,
  planGenerationLimits,
  planForm,
  planRequest,
  quotaShare,
  quotaText,
  rateLimitLabel,
  rateLimitText,
  shortRateText,
  salesOpen,
  subscriptionOngoing,
  subscriptionPriceText,
  subscriptionStatusText,
  usageSeries,
  usageTotals,
  userChange,
  userForm,
  validPlanId,
} from './accountData'

const NOW = Date.parse('2026-12-09T10:00:00Z')

describe('parseStoredSession', () => {
  it('reads a valid, unexpired session', () => {
    const s = { session: 'abc', expiresAt: '2027-01-08T10:00:00Z' }
    expect(parseStoredSession(JSON.stringify(s), NOW)).toEqual(s)
  })

  it('ignores missing, malformed and expired sessions', () => {
    expect(parseStoredSession(null, NOW)).toBeNull()
    expect(parseStoredSession('not json', NOW)).toBeNull()
    expect(parseStoredSession('{"session":""}', NOW)).toBeNull()
    expect(parseStoredSession('{"session":"abc","expiresAt":"soon"}', NOW)).toBeNull()
    expect(parseStoredSession('{"session":"abc","expiresAt":"2026-12-09T09:59:59Z"}', NOW)).toBeNull()
  })
})

describe('quotas', () => {
  it('shows the count alone without a quota, and no share', () => {
    expect(quotaShare({ used: 5, limit: null, remaining: null })).toBe(0)
    expect(quotaText({ used: 1234, limit: null, remaining: null })).toBe('1,234')
  })

  it('caps the share at 1', () => {
    expect(quotaShare({ used: 50, limit: 200, remaining: 150 })).toBe(0.25)
    expect(quotaShare({ used: 300, limit: 200, remaining: 0 })).toBe(1)
    expect(quotaText({ used: 50, limit: 10000, remaining: 9950 })).toBe('50 of 10,000')
  })
})

describe('rate limits', () => {
  it('says the window in words', () => {
    expect(rateLimitText({ permitLimit: 3, windowSeconds: 1 })).toBe('3 per second')
    expect(rateLimitText({ permitLimit: 30, windowSeconds: 10 })).toBe('30 per 10 seconds')
    expect(rateLimitText({ permitLimit: 1, windowSeconds: 0.5 })).toBe('1 per 0.5 seconds')
    expect(rateLimitText({ permitLimit: 30, windowSeconds: 60 })).toBe('30 per minute')
    expect(rateLimitText({ permitLimit: 5, windowSeconds: 3600 })).toBe('5 per hour')
    expect(rateLimitText({ permitLimit: 1200, windowSeconds: 120 })).toBe('1,200 per 2 minutes')
    expect(generationThrottleText({ permitLimit: 1, windowSeconds: 5, concurrency: 1 })).toBe('1 per 5 seconds, 1 at a time')
  })

  it('fits a table cell', () => {
    expect(shortRateText({ permitLimit: 3, windowSeconds: 1 })).toBe('3/s')
    expect(shortRateText({ permitLimit: 30, windowSeconds: 10 })).toBe('30/10 s')
    expect(shortRateText({ permitLimit: 30, windowSeconds: 60 })).toBe('30/min')
    expect(shortRateText({ permitLimit: 5, windowSeconds: 3600 })).toBe('5/h')
  })

  it('shows a plan by its quotas, else by its rate limits', () => {
    const rateLimits = [
      { policy: 'point', permitLimit: 3, windowSeconds: 1 },
      { policy: 'line', permitLimit: 1, windowSeconds: 1 },
      { policy: 'model', permitLimit: 5, windowSeconds: 1 },
      { policy: 'panorama', permitLimit: 30, windowSeconds: 10 },
    ]
    const free = { monthlyElevation: null, monthlyGeneration: null, rateLimits, generationThrottle: { permitLimit: 1, windowSeconds: 5, concurrency: 1 } }
    expect(planElevationLimits(free)).toEqual(['point 3/s', 'line 1/s'])
    expect(planGenerationLimits(free)).toEqual(['1/5 s', 'panorama 30/10 s'])
    const pro = { ...free, monthlyElevation: 1000000, monthlyGeneration: 5000 }
    expect(planElevationLimits(pro)).toEqual(['1,000,000/month'])
    expect(planGenerationLimits(pro)).toEqual(['5,000/month'])
    // An older API sends no limits
    const old = { monthlyElevation: null, monthlyGeneration: null, rateLimits: [], generationThrottle: null }
    expect(planElevationLimits(old)).toEqual(['No quota'])
    expect(planGenerationLimits(old)).toEqual(['No quota'])
  })

  it('names the policies, and shows unknown ones as is', () => {
    expect(rateLimitLabel('point')).toBe('Elevation at a point')
    expect(rateLimitLabel('tiles')).toBe('tiles')
  })
})

describe('billing', () => {
  it('formats amounts in minor units', () => {
    expect(formatMoney(900, 'EUR')).toBe('€9.00')
    expect(formatMoney(123456, 'USD')).toBe('$1,234.56')
    expect(formatMoney(1500, 'JPY')).toBe('¥1,500')
    expect(formatMoney(900, 'not a currency')).toBe('900 not a currency')
  })

  it('says the price and cycle of a subscription', () => {
    const s = { amount: 900, currency: 'EUR', interval: 'month', frequency: 1 }
    expect(subscriptionPriceText(s)).toBe('€9.00 per month')
    expect(subscriptionPriceText({ ...s, interval: 'month', frequency: 3 })).toBe('€9.00 per 3 months')
    expect(subscriptionPriceText({ ...s, interval: null })).toBe('€9.00')
    expect(subscriptionPriceText({ ...s, amount: null })).toBe('')
    expect(subscriptionStatusText('past_due')).toBe('Payment due')
    expect(subscriptionStatusText('new_status')).toBe('new_status')
  })

  it('knows when a subscription must be canceled before deleting the account', () => {
    expect(subscriptionOngoing(null)).toBe(false)
    expect(subscriptionOngoing({ status: 'active', endsAt: null })).toBe(true)
    expect(subscriptionOngoing({ status: 'paused', endsAt: null })).toBe(true)
    expect(subscriptionOngoing({ status: 'active', endsAt: '2027-01-09T00:00:00Z' })).toBe(false)
    expect(subscriptionOngoing({ status: 'canceled', endsAt: null })).toBe(false)
  })

  it('opens the checkout in production, and in the sandbox only locally', () => {
    const live = { checkout: true, clientToken: 'live_x', environment: 'production' as const }
    const sandbox = { checkout: true, clientToken: 'test_x', environment: 'sandbox' as const }
    expect(salesOpen(live, 'elevationapi.com')).toBe(true)
    expect(salesOpen(sandbox, 'elevationapi.com')).toBe(false)
    expect(salesOpen(sandbox, 'localhost')).toBe(true)
    expect(salesOpen({ ...live, checkout: false }, 'elevationapi.com')).toBe(false)
    expect(salesOpen({ ...live, clientToken: null }, 'localhost')).toBe(false)
  })
})

describe('days', () => {
  it('covers the last n days, today included', () => {
    expect(lastDays(30, NOW)).toEqual({ from: '2026-11-10', to: '2026-12-09' })
    expect(dayRange('2026-11-29', '2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'])
  })
})

const row = (day: string, bucket: DailyUsageRow['bucket'], audience: DailyUsageRow['audience'], requests: number): DailyUsageRow => ({
  day,
  bucket,
  audience,
  requests,
  rejectedRate: 1,
  rejectedQuota: 0,
  rejectedAuth: 2,
  clients: 1,
})

describe('usage', () => {
  const rows = [
    row('2026-12-01', 'elevation', 'site', 10),
    row('2026-12-01', 'elevation', 'registered', 4),
    row('2026-12-03', 'elevation', 'other', 7),
    row('2026-12-03', 'generation', 'site', 2),
  ]

  it('fills every day of the range for each audience', () => {
    const s = usageSeries(rows, 'elevation', '2026-12-01', '2026-12-03')
    expect(s.days).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
    expect(s.requests).toEqual({ registered: [4, 0, 0], site: [10, 0, 0], other: [0, 0, 7] })
  })

  it('totals per bucket and audience', () => {
    const t = usageTotals(rows)
    expect(t.get('elevation:site')).toEqual({ requests: 10, rejectedRate: 1, rejectedQuota: 0, rejectedAuth: 2 })
    expect(t.get('generation:site')?.requests).toBe(2)
    expect(t.get('generation:other')).toBeUndefined()
  })
})

const user: AdminUser = {
  id: 'u1',
  email: 'a@example.org',
  status: 'active',
  isAdmin: false,
  planId: 'free',
  planName: 'Free',
  planUntil: null,
  createdAt: '2026-12-01T00:00:00Z',
  lastLoginAt: null,
  activeKeys: 0,
}

describe('userChange', () => {
  it('is null when nothing changed', () => {
    expect(userChange(user, userForm(user))).toBeNull()
  })

  it('sends only the changed fields, planUntil with planId', () => {
    expect(userChange(user, { ...userForm(user), status: 'suspended' })).toEqual({ status: 'suspended' })
    expect(userChange(user, { ...userForm(user), planId: 'pro' })).toEqual({ planId: 'pro', planUntil: null })
    const until = userChange(user, { ...userForm(user), planId: 'pro', planUntil: '2027-01-01T12:00' })
    expect(until?.planId).toBe('pro')
    expect(until?.planUntil).toBe(new Date('2027-01-01T12:00').toISOString())
  })

  it('clears an end date by sending the plan again', () => {
    const comp = { ...user, planId: 'pro', planName: 'Pro', planUntil: '2027-01-01T12:00:00Z' }
    expect(userChange(comp, { ...userForm(comp), planUntil: '' })).toEqual({ planId: 'pro', planUntil: null })
  })
})

describe('plans', () => {
  it('checks ids like the API', () => {
    expect(validPlanId('pro-2')).toBe(true)
    expect(validPlanId('Pro')).toBe(false)
    expect(validPlanId('anonymous')).toBe(false)
    expect(validPlanId('')).toBe(false)
  })

  it('reads quota fields: empty is unlimited', () => {
    expect(parseQuotaInput('')).toBeNull()
    expect(parseQuotaInput(' 10,000 ')).toBe(10000)
    expect(parseQuotaInput('1.5')).toBeUndefined()
    expect(parseQuotaInput('-1')).toBeUndefined()
  })

  it('builds the request from the form, or says what is wrong', () => {
    expect(planRequest({ ...planForm(null), id: 'pro', name: ' Pro ', monthlyElevation: '100000', rateMultiplier: '4' })).toEqual({
      id: 'pro',
      name: 'Pro',
      monthlyElevation: 100000,
      monthlyGeneration: null,
      rateMultiplier: 4,
      generationWindowSeconds: null,
      generationConcurrency: null,
      paddlePriceId: null,
      active: true,
    })
    expect(planRequest({ ...planForm(null), id: 'pro', name: 'Pro', paddlePriceId: ' pri_01hv8x2abcdef ' })).toMatchObject({ paddlePriceId: 'pri_01hv8x2abcdef' })
    expect(planRequest({ ...planForm(null), id: 'pro', name: 'Pro', paddlePriceId: 'price_1' })).toMatch(/Paddle price/)
    expect(planRequest({ ...planForm(null), id: 'free', name: 'Free', paddlePriceId: 'pri_01hv8x2abcdef' })).toMatch(/Free is never sold/)
    expect(planRequest({ ...planForm(null), id: 'pro', name: 'Pro', rateMultiplier: '0' })).toMatch(/Rate multiplier/)
    expect(planRequest({ ...planForm(null), id: 'pro', name: 'Pro', generationConcurrency: '65' })).toMatch(/Concurrent/)
  })
})
