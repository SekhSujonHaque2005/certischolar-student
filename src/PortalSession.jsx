import { createContext, useContext, useEffect, useRef, useState } from 'react'

const PortalSession = createContext(null)

export function usePortalSession() {
  return useContext(PortalSession)
}

function getAuthOrigin() {
  try {
    const url = new URL(import.meta.env.VITE_AUTH_PORTAL_URL)
    return url.protocol === 'https:' && !url.username && !url.password ? url.origin : null
  } catch {
    return null
  }
}

const authOrigin = getAuthOrigin()
const credentials = { credentials: 'include', cache: 'no-store', redirect: 'error' }

export function PortalSessionGate({ role, children }) {
  const [session, setSession] = useState(null)
  const [state, setState] = useState('checking')
  const [retry, setRetry] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)
  const currentCheck = useRef(null)
  const signedOut = state === 'signed-out'
  const login = authOrigin && new URL('/login?portal=' + encodeURIComponent(role), authOrigin)

  useEffect(() => {
    if (!authOrigin || signedOut) return

    const controller = new AbortController()
    currentCheck.current = controller
    let refresh
    async function checkSession() {
      try {
        const response = await fetch(new URL('/v1/auth/portal-token?portal=' + encodeURIComponent(role), authOrigin), {
          ...credentials,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        if (response.status === 401 || response.status === 403) {
          setSession(null)
          setState(response.status === 403 ? 'denied' : 'sign-in')
          return
        }
        if (!response.ok) throw new Error('Portal session unavailable')
        const { access_token: accessToken, expires_in: expiresIn, claims } = await response.json()
        if (controller.signal.aborted) return
        if (!accessToken || !Number.isFinite(expiresIn) || expiresIn <= 0 || claims?.primary_role !== role) {
          throw new Error('Invalid portal session')
        }
        setSession({ accessToken, claims })
        setState('ready')
        refresh = window.setTimeout(checkSession, Math.max(1000, (expiresIn - 30) * 1000))
      } catch {
        if (controller.signal.aborted) return
        setSession(null)
        setState('unavailable')
      }
    }

    checkSession()
    return () => {
      controller.abort()
      currentCheck.current = null
      window.clearTimeout(refresh)
    }
  }, [role, retry, signedOut])

  async function signOut() {
    setSigningOut(true)
    setSignOutFailed(false)
    try {
      const response = await fetch(new URL('/v1/auth/logout', authOrigin), { ...credentials, method: 'POST' })
      if (!response.ok) throw new Error('Sign-out unavailable')
      currentCheck.current?.abort()
      setSession(null)
      setState('signed-out')
    } catch {
      setSignOutFailed(true)
    } finally {
      setSigningOut(false)
    }
  }

  if (import.meta.env.DEV && !authOrigin) return children

  if (session) {
    return (
      <PortalSession value={{ ...session, signOut, signingOut, signOutFailed }}>
        {children}
      </PortalSession>
    )
  }

  const unavailable = state === 'unavailable'
  const title = !authOrigin ? 'Portal sign-in is unavailable'
    : state === 'checking' ? 'Checking your session'
      : state === 'denied' ? 'This account cannot access this portal'
        : unavailable ? 'We could not check your session'
          : state === 'signed-out' ? 'You are signed out' : 'Sign in to continue'

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-start justify-center gap-5 p-8 text-slate-900">
      <h1 className="text-2xl font-bold" aria-live="polite">{title}</h1>
      {unavailable && (
        <div className="flex flex-wrap gap-4">
          <button type="button" className="underline" onClick={() => {
            setState('checking')
            setRetry((count) => count + 1)
          }}>Try again</button>
          <button type="button" className="underline" onClick={signOut} disabled={signingOut}>Sign out</button>
        </div>
      )}
      {(state === 'sign-in' || state === 'denied' || state === 'signed-out') && login && (
        <a className="rounded-lg bg-slate-900 px-4 py-2 text-white" href={login.href} onClick={() => {
          try {
            if (window.location.hash.startsWith('#/')) {
              window.sessionStorage.setItem('cs-workspace-route', window.location.hash)
            }
          } catch { /* The browser can still continue to sign-in. */ }
        }}>Go to CertiScholar sign-in</a>
      )}
      {signOutFailed && <p role="alert">Sign-out could not be confirmed. Try again.</p>}
    </main>
  )
}

export function PortalSignOut() {
  const session = useContext(PortalSession)
  if (!session) return null

  return (
    <div className="flex flex-col items-end">
      <button type="button" onClick={session.signOut} disabled={session.signingOut}
        className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100">
        {session.signingOut ? 'Signing out' : 'Sign out'}
      </button>
      {session.signOutFailed && <span role="alert" className="text-xs text-red-700">Try signing out again.</span>}
    </div>
  )
}
