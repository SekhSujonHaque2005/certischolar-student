import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { MotionConfig } from 'framer-motion'
import { ChevronDown, Menu, Search, Settings2, ShieldCheck, User, X } from 'lucide-react'
import BrandMark from './BrandMark.jsx'
import config from './config.json'
import { WorkspaceTokenContext } from './Fields.jsx'
import { Notice } from './Resources.jsx'
import { getOnboarding } from './ui/accountApi.js'
import GlobalSearch from './ui/GlobalSearch.jsx'
import NotificationBell from './ui/NotificationBell.jsx'
import VerificationGateModal from './ui/VerificationGateModal.jsx'
import './workspace.css'

const Overview = lazy(() => import('./Overview.jsx'))
const Section = lazy(() => import('./Section.jsx'))
const ApplyWizard = lazy(() => import('./ApplyWizard.jsx'))
const CatalogExplorer = lazy(() => import('./CatalogExplorer.jsx'))
const DocumentVault = lazy(() => import('./DocumentVault.jsx'))
const OnboardingPage = lazy(() => import('./ui/OnboardingPage.jsx'))
const ProfilePage = lazy(() => import('./ui/ProfilePage.jsx'))
const SettingsPage = lazy(() => import('./ui/SettingsPage.jsx'))

const customPages = [
  { slug: 'apply', title: 'Apply', lead: 'Guided 4-step scholarship submission with AI drafting and proof upload.' },
  { slug: 'scholarships', title: 'Catalog', lead: 'Explore open LPU & CSR scholarships with live eligibility fit scores.' },
  { slug: 'applications', title: 'Applications', lead: 'Track document verification, reviewer messages, and award decisions.' },
  { slug: 'vault', title: 'Vault', lead: 'View and download your saved verification certificates.' },
  { slug: 'onboarding', title: 'Verification', lead: 'Upload your Student ID for institutional account activation.' },
  { slug: 'profile', title: 'Profile', lead: 'Manage academic profile, completeness advisor, and photo.' },
  { slug: 'settings', title: 'Settings', lead: 'Update language, accessibility scale, notification alerts, and password.' },
]

const allNav = [
  { slug: '', title: 'Overview', lead: config.description },
  ...customPages,
  ...config.sections.filter(s => !customPages.some(c => c.slug === s.slug)),
]

const subscribeRoute = cb => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb) }
const getRoute = () => window.location.hash

export default function Workspace({ session, signOut }) {
  const hash = useSyncExternalStore(subscribeRoute, getRoute)
  const [rawSection, rawQuery] = hash.replace(/^#\/?/, '').split('?')
  const route = rawSection.replace(/\/$/, '')
  const active = allNav.find(item => item.slug === route) || allNav[0]

  const [epoch, setEpoch] = useState(0)
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [gateOpen, setGateOpen] = useState(false)
  const [onboarding, setOnboarding] = useState(null)
  const [displayPrefs, setDisplayPrefs] = useState({ fontScale: 100, density: 'comfortable' })
  const headlineRef = useRef(null)

  const runtime = {
    token: session?.accessToken,
    claims: session?.claims,
    epoch,
    onboarding,
    scheme: new URLSearchParams(rawQuery).get('scheme'),
    refresh: () => setEpoch(v => v + 1),
    onVerificationRequired: () => setGateOpen(true),
  }

  useEffect(() => {
    if (!runtime.token) return
    getOnboarding(runtime.token).then(setOnboarding).catch(() => {})
  }, [runtime.token, epoch])

  useEffect(() => {
    document.title = `${active?.title || 'Student Portal'} | CertiScholar`
    window.scrollTo(0, 0)
  }, [route, active])

  function renderPage() {
    if (!route) return <Overview config={config} runtime={runtime} />
    if (route === 'apply') return <ApplyWizard runtime={runtime} onVerificationRequired={() => setGateOpen(true)} />
    if (route === 'scholarships' && !runtime.scheme) return <CatalogExplorer runtime={runtime} />
    if (route === 'vault') return <DocumentVault runtime={runtime} />
    if (route === 'onboarding') return <OnboardingPage config={config} runtime={runtime} onVerifiedChange={setOnboarding} />
    if (route === 'profile') return <ProfilePage config={config} runtime={runtime} />
    if (route === 'settings') return <SettingsPage config={config} runtime={runtime} signOut={signOut} displayPrefs={displayPrefs} onDisplayChange={setDisplayPrefs} />
    const section = config.sections.find(item => item.slug === route)
    return section ? <Section section={section} runtime={runtime} /> : <Notice>Requested section unavailable.</Notice>
  }

  const identity = session?.claims?.name || 'Scholar'
  const navLinks = allNav.slice(0, 7)

  return (
    <MotionConfig reducedMotion="user">
      <WorkspaceTokenContext.Provider value={runtime.token || ''}>
        <div
          className={`cs-shell cs-student-editorial${displayPrefs.density === 'compact' ? ' cs-compact' : ''}`}
          data-portal="student"
          style={{ fontSize: `${Math.round(14 * (displayPrefs.fontScale || 100) / 100)}px` }}
        >
          <header className="cs-editorial-header">
            <div className="cs-editorial-bar">
              <a className="cs-brand" href="#/">
                <BrandMark subtitle="Student Portal" />
              </a>
              <nav className="cs-editorial-nav" aria-label="Student primary navigation">
                {navLinks.map(item => (
                  <a
                    key={item.slug}
                    href={`#/${item.slug}`}
                    className={`cs-editorial-link${route === item.slug ? ' is-active' : ''}`}
                  >
                    {item.title}
                  </a>
                ))}
              </nav>
              <div className="cs-top-actions">
                <button type="button" className="cs-icon-button" aria-label="Search workspace" onClick={() => setSearchOpen(true)}>
                  <Search size={17} />
                </button>
                <NotificationBell token={runtime.token} epoch={epoch} />
                <a className="cs-icon-button" href="#/settings" aria-label="Settings"><Settings2 size={17} /></a>
                <details className="cs-account">
                  <summary><span className="cs-avatar">{identity.slice(0, 2).toUpperCase()}</span><span>{identity}</span><ChevronDown size={14} /></summary>
                  <div className="cs-account-menu">
                    <a className="cs-account-link" href="#/profile" onClick={e => { const d = e.currentTarget.closest('details'); if (d) d.open = false }}><User size={15} /><span>Profile</span></a>
                    <a className="cs-account-link" href="#/settings" onClick={e => { const d = e.currentTarget.closest('details'); if (d) d.open = false }}><Settings2 size={15} /><span>Settings</span></a>
                    <a className="cs-account-link" href="#/onboarding" onClick={e => { const d = e.currentTarget.closest('details'); if (d) d.open = false }}><ShieldCheck size={15} /><span>Verification</span></a>
                    {signOut}
                  </div>
                </details>
                <button type="button" className="cs-icon-button cs-mobile-toggle" aria-label="Menu" onClick={() => setMenuOpen(v => !v)}>
                  {menuOpen ? <X size={18} /> : <Menu size={18} />}
                </button>
              </div>
            </div>
            {menuOpen && (
              <nav className="cs-editorial-mobile-nav" aria-label="Mobile menu">
                {allNav.map(item => (
                  <a key={item.slug} href={`#/${item.slug}`} onClick={() => setMenuOpen(false)}>
                    {item.title}
                  </a>
                ))}
              </nav>
            )}
          </header>

          <main className="cs-editorial-main">
            {route !== '' && (
              <div className="cs-head" style={{ marginBottom: 18 }}>
                <h1 ref={headlineRef} tabIndex={-1} style={{ fontFamily: "'Lora', Georgia, serif", fontSize: 'clamp(24px, 2.8vw, 32px)', fontWeight: 600 }}>
                  {active.title}
                </h1>
                {active.lead && <p style={{ color: 'var(--cs-muted)', marginTop: 4 }}>{active.lead}</p>}
              </div>
            )}
            <Suspense fallback={<Notice>Loading workspace...</Notice>}>
              {renderPage()}
            </Suspense>
          </main>

          <GlobalSearch pages={allNav} open={searchOpen} onOpenChange={setSearchOpen} />
          <VerificationGateModal open={gateOpen} onOpenChange={setGateOpen} onboarding={onboarding} role="student" />
        </div>
      </WorkspaceTokenContext.Provider>
    </MotionConfig>
  )
}
