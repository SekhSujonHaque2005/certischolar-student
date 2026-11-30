import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { Bell, ChevronDown, ChevronRight, CircleHelp, FileCheck2, FileClock, Files, GraduationCap, House, LayoutGrid,
  ListChecks, Menu, Search, Settings2, ShieldCheck, User, X } from 'lucide-react'
import BrandMark from './BrandMark.jsx'
import config from './config.json'
import { Notice } from './Resources.jsx'
import './workspace.css'

const Overview = lazy(() => import('./Overview.jsx'))
const Section = lazy(() => import('./Section.jsx'))
const ProfileSettings = lazy(() => import('./ProfileSettings.jsx'))

const EASE = [0.22, 1, 0.36, 1]
const home = { slug: '', title: 'Overview', lead: config.description }
const profileSection = {
  slug: 'profile',
  title: 'Profile and settings',
  lead: 'Review your account identity, security access, and workspace display preferences.',
}
const allSections = [...config.sections, profileSection]

const query = window.matchMedia('(max-width: 800px)')
const icons = {
  applications: Files, scholarships: GraduationCap, documents: Files, awards: ShieldCheck, tasks: ListChecks, marketplace: LayoutGrid, passport: ShieldCheck,
  support: CircleHelp, preferences: Settings2, inbox: Bell, cases: FileCheck2, appeals: FileClock,
  passports: ShieldCheck, organizations: LayoutGrid, listings: GraduationCap, evidence: Files, schemes: GraduationCap, cycles: FileClock,
  staff: ShieldCheck, policy: Files, verification: FileCheck2, sources: Search, moderation: FileCheck2,
  partners: LayoutGrid, audit: ListChecks, settings: Settings2, operations: FileCheck2, profile: User,
}

const subscribeRoute = callback => {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}
const getRoute = () => window.location.hash
const subscribeLayout = callback => {
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}
const isMobile = () => query.matches

function loadDisplayPrefs() {
  try {
    const raw = window.localStorage.getItem('cs-portal-display')
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        fontScale: [90, 100, 110].includes(parsed.fontScale) ? parsed.fontScale : 100,
        density: parsed.density === 'compact' ? 'compact' : 'comfortable',
      }
    }
  } catch { /* Fallback to defaults when storage is unavailable. */ }
  return { fontScale: 100, density: 'comfortable' }
}

export default function Workspace({ session, signOut }) {
  const hash = useSyncExternalStore(subscribeRoute, getRoute)
  const [section, intent] = hash.replace(/^#\/?/, '').split('?')
  const route = section.replace(/\/$/, '')
  const mobile = useSyncExternalStore(subscribeLayout, isMobile)
  const active = route ? allSections.find(item => item.slug === route) : home
  const [epoch, setEpoch] = useState(0)
  const [opened, setOpened] = useState(false)
  const [search, setSearch] = useState('')
  const [displayPrefs, setDisplayPrefs] = useState(loadDisplayPrefs)
  const trigger = useRef(null)
  const closeButton = useRef(null)
  const headline = useRef(null)
  const previousRoute = useRef(route)
  const showMenu = mobile && opened
  const runtime = {
    token: session?.accessToken, claims: session?.claims, epoch,
    scheme: config.role === 'student' ? new URLSearchParams(intent).get('scheme') : null,
    refresh: () => setEpoch(value => value + 1),
  }
  const identity = session?.claims?.name || session?.claims?.tenant_id

  function updateDisplayPrefs(next) {
    setDisplayPrefs(next)
    try {
      window.localStorage.setItem('cs-portal-display', JSON.stringify(next))
    } catch { /* Non-persistent preference in restricted contexts. */ }
  }

  function closeMenu(restore) {
    setOpened(false)
    if (restore) trigger.current?.focus()
  }

  useEffect(() => {
    if (!session || window.location.hash) return
    try {
      const pending = window.sessionStorage.getItem('cs-workspace-route')
      window.sessionStorage.removeItem('cs-workspace-route')
      if (pending?.startsWith('#/')) window.location.hash = pending
    } catch { /* The signed-in workspace still opens normally. */ }
  }, [session])

  useEffect(() => {
    document.title = `${active?.title || 'Page unavailable'} | CertiScholar`
    if (previousRoute.current !== route) {
      previousRoute.current = route
      headline.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [route, active])

  useEffect(() => {
    if (!showMenu) return
    closeButton.current?.focus()
    function handleKey(event) {
      if (event.key === 'Escape') {
        setOpened(false)
        trigger.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [showMenu])

  const menu = [home, ...allSections].filter(item => !search.trim() ||
    item.title.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`cs-shell${displayPrefs.density === 'compact' ? ' cs-compact' : ''}`}
        style={{ fontSize: `${Math.round(14 * displayPrefs.fontScale / 100)}px` }}
      >
        <a className="cs-skip" href="#cs-content" onClick={event => {
          event.preventDefault()
          headline.current?.focus()
        }}>Skip to content</a>
        {showMenu && <button className="cs-scrim" type="button" tabIndex={-1} aria-label="Close navigation" onClick={() => closeMenu(true)} />}
        <aside id="cs-navigation" className={`cs-sidebar${showMenu ? ' cs-sidebar-open' : ''}`}
          inert={mobile && !showMenu} aria-hidden={mobile && !showMenu || undefined}>
          <div className="cs-brand-row">
            <a className="cs-brand" href="#/" onClick={() => closeMenu(false)}>
              <BrandMark subtitle={config.title} />
            </a>
            {mobile && <button ref={closeButton} className="cs-icon-button" type="button" onClick={() => closeMenu(true)} aria-label="Close navigation"><X size={19} /></button>}
          </div>
          <div className="cs-nav-search"><Search size={16} /><input value={search} onChange={event => setSearch(event.target.value)}
            placeholder="Find a page" aria-label="Find a page" /></div>
          <nav className="cs-navigation" aria-label="Workspace menu">
            {menu.map(item => {
              const Icon = icons[item.slug] || House
              const current = item.slug === route
              return (
                <a href={'#/' + item.slug} key={item.slug} onClick={() => closeMenu(current)}
                  aria-current={current ? 'page' : undefined}>
                  {current && (
                    <motion.span
                      layoutId="cs-nav-active"
                      className="cs-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      aria-hidden="true"
                    />
                  )}
                  <Icon size={17} strokeWidth={1.85} />
                  <span>{item.title}</span>
                </a>
              )
            })}
            {!menu.length && <p>No pages match.</p>}
          </nav>
          <div className="cs-sidebar-footer">
            <span className="cs-footer-dot" aria-hidden="true" />
            <div><strong>{session?.claims?.tenant_id || 'Lovely Professional University'}</strong><small>{session ? 'Institutional workspace' : 'Local preview mode'}</small></div>
          </div>
        </aside>
        <div className="cs-main-shell" inert={showMenu}>
          <header className="cs-top">
            <div className="cs-top-left">
              <button ref={trigger} type="button" className="cs-icon-button cs-menu-trigger" aria-label="Open navigation"
                aria-controls="cs-navigation" aria-expanded={showMenu} onClick={() => setOpened(true)}><Menu size={21} /></button>
              <nav className="cs-breadcrumb" aria-label="Breadcrumb">
                <a href="#/">Workspace</a>
                <ChevronRight size={14} />
                <span>{active?.title || 'Page unavailable'}</span>
              </nav>
            </div>
            <div className="cs-top-actions">
              <span className="cs-role-chip">{config.role}</span>
              <a className="cs-icon-button" href="#/inbox" aria-label="Notifications" title="Notifications"><Bell size={19} /></a>
              <a className={`cs-icon-button${route === 'profile' ? ' cs-icon-active' : ''}`} href="#/profile" aria-label="Profile and settings" title="Profile and settings"><User size={19} /></a>
              {identity && <details className="cs-account">
                <summary><span className="cs-avatar">{identity.slice(0, 2).toUpperCase()}</span><span>{identity}</span><ChevronDown size={15} /></summary>
                <div className="cs-account-menu">
                  <a className="cs-account-link" href="#/profile">Profile &amp; settings</a>
                  {signOut}
                </div>
              </details>}
            </div>
          </header>
          <main id="cs-content" className="cs-main">
            <AnimatePresence mode="wait">
              <motion.div
                key={route || 'overview'}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: EASE }}
              >
                <header className="cs-page-head">
                  <div>
                    <span className="cs-eyebrow">{config.title}</span>
                    <h1 tabIndex={-1} ref={headline}>{active?.title || 'Page unavailable'}</h1>
                    {active?.lead && <p>{active.lead}</p>}
                  </div>
                  <div className="cs-page-actions">
                    {route !== 'profile' && <a className="cs-button" href="#/profile"><Settings2 size={15} /> Profile &amp; settings</a>}
                    {active && runtime.token && <button className="cs-button cs-primary" type="button" onClick={runtime.refresh}>Refresh data</button>}
                  </div>
                </header>
                {!active ? <Notice><a href="#/">Return to overview</a></Notice> :
                  <Suspense fallback={<Notice>Loading page…</Notice>}>
                    {active === home ? <Overview config={config} runtime={runtime} /> :
                      active === profileSection ? <ProfileSettings config={config} runtime={runtime} signOut={signOut}
                        displayPrefs={displayPrefs} onDisplayChange={updateDisplayPrefs} /> :
                      <Section key={route} section={active} runtime={runtime} />}
                  </Suspense>}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </MotionConfig>
  )
}
