import { computed, ref, shallowRef } from 'vue'
import { ApiError, account as accountApi, setSessionProvider } from '@/api/client'
import type { Account, AccountSession } from '@/api/types'
import { parseStoredSession } from './accountData'

/**
 * The visitor's account session (api/account). It is kept in localStorage (disclosed on /privacy#account) so that
 * signing in survives a reload, and only once the visitor signs in. While it lasts, every API call carries it
 * (setSessionProvider), so the account's plan applies on the site too.
 */
export const SESSION_STORAGE_KEY = 'dem.account'

const EXPIRED = 'Your session has expired. Sign in again.'

function readStorage(): AccountSession | null {
  try {
    return parseStoredSession(localStorage.getItem(SESSION_STORAGE_KEY), Date.now())
  } catch {
    return null
  }
}

function writeStorage(s: AccountSession | null) {
  try {
    if (s) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    /* storage disabled: the session lasts until the page is closed */
  }
}

const session = ref<AccountSession | null>(typeof window === 'undefined' ? null : readStorage())
const me = shallowRef<Account | null>(null)

function clear() {
  session.value = null
  me.value = null
  writeStorage(null)
}

/** The session token, or null when signed out or expired (an expired one is removed). */
export function currentSession(): string | null {
  const s = session.value
  if (s && Date.parse(s.expiresAt) > Date.now()) return s.session
  if (s) clear()
  return null
}

/** The session when the account is an admin's (once `me` is loaded): gallery moderation accepts it too. */
export function adminSession(): string | null {
  return me.value?.isAdmin ? currentSession() : null
}

if (typeof window !== 'undefined') {
  setSessionProvider(currentSession)
  // Signing in or out in another tab applies here too.
  window.addEventListener('storage', (e) => {
    if (e.key !== SESSION_STORAGE_KEY) return
    session.value = readStorage()
    me.value = null
  })
}

/**
 * Runs a call with the session. A 401 (expired, revoked or suspended) signs out and rethrows with a readable
 * message.
 */
async function call<T>(fn: (session: string) => Promise<T>): Promise<T> {
  const s = currentSession()
  if (!s) throw new ApiError(401, EXPIRED)
  try {
    return await fn(s)
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      if (session.value?.session === s) clear()
      throw new ApiError(401, EXPIRED)
    }
    throw e
  }
}

async function refresh(signal?: AbortSignal): Promise<Account> {
  const account = await call((s) => accountApi.me(s, signal))
  me.value = account
  return account
}

export function useAccount() {
  return {
    signedIn: computed(() => session.value !== null),
    /** Loaded by refresh(); null until then. */
    me: computed(() => me.value),
    isAdmin: computed(() => me.value?.isAdmin === true),

    requestLink: (email: string) => accountApi.requestLink(email),

    /** Exchanges a sign-in link's token for a session, then loads the account. */
    async signIn(linkToken: string) {
      const s = await accountApi.signIn(linkToken)
      session.value = s
      writeStorage(s)
      await refresh()
    },

    async signOut() {
      const s = currentSession()
      clear()
      if (s) await accountApi.signOut(s).catch(() => {})
    },

    /** Deletes the account (confirmed by its email address), then forgets the session. */
    async deleteAccount(confirmEmail: string) {
      await call((s) => accountApi.deleteAccount(s, confirmEmail))
      clear()
    },

    refresh,
    call,
  }
}
