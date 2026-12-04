import { useEffect, useState } from 'react'
import { ArrowRight, Bookmark, Calendar, GraduationCap, Lock } from 'lucide-react'
import { addShortlist, listShortlist, matchSchemes, removeShortlist } from './ui/accountApi.js'
import { DoubleBezelCard, RadixTabs } from './ui/RadixUI.jsx'

const LOCAL_SHORTLIST_KEY = 'cs_student_shortlist'

function readLocalShortlist() {
  try {
    const raw = window.localStorage.getItem(LOCAL_SHORTLIST_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed.filter(item => typeof item === 'string') : [])
  } catch {
    return new Set()
  }
}

function writeLocalShortlist(codes) {
  try {
    window.localStorage.setItem(LOCAL_SHORTLIST_KEY, JSON.stringify([...codes]))
  } catch {
    // Ignore storage quota or private-mode restriction
  }
}

export default function CatalogExplorer({ runtime }) {
  const token = runtime.token
  const [tab, setTab] = useState('matched')
  const [schemes, setSchemes] = useState([])
  const [savedExtras, setSavedExtras] = useState([])
  const [savedCodes, setSavedCodes] = useState(() => (token ? new Set() : readLocalShortlist()))
  const [busyCodes, setBusyCodes] = useState(() => new Set())
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      matchSchemes(token),
      token ? listShortlist(token) : Promise.resolve(null),
    ])
      .then(([matched, saved]) => {
        if (!active) return
        setSchemes(matched?.results || [])
        if (saved) {
          const rows = saved.results || []
          setSavedExtras(rows)
          setSavedCodes(new Set(rows.map(item => item.code)))
        } else {
          setSavedExtras([])
          setSavedCodes(readLocalShortlist())
        }
      })
      .catch(err => {
        if (!active) return
        setError(err?.message || 'Unable to load scholarship catalog.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [token, runtime.epoch])

  async function toggleBookmark(code) {
    if (!code || busyCodes.has(code)) return
    const wasSaved = savedCodes.has(code)
    setError('')
    setNotice('')

    if (!token) {
      const next = new Set(savedCodes)
      if (wasSaved) next.delete(code)
      else next.add(code)
      setSavedCodes(next)
      writeLocalShortlist(next)
      setNotice(wasSaved ? 'Removed from saved bookmarks in local preview.' : 'Bookmarked in local preview. Sign in to sync across devices.')
      return
    }

    setBusyCodes(prev => new Set(prev).add(code))
    try {
      if (wasSaved) {
        await removeShortlist(token, code)
      } else {
        await addShortlist(token, code)
      }
      setSavedCodes(prev => {
        const next = new Set(prev)
        if (wasSaved) next.delete(code)
        else next.add(code)
        return next
      })
      if (!wasSaved) {
        const matched = schemes.find(item => item.code === code)
        if (matched) {
          setSavedExtras(prev => (prev.some(item => item.code === code) ? prev : [matched, ...prev]))
        }
      }
    } catch (err) {
      setError(err?.message || 'Could not update bookmark. Please try again.')
    } finally {
      setBusyCodes(prev => {
        const next = new Set(prev)
        next.delete(code)
        return next
      })
    }
  }

  const knownByCode = new Map()
  for (const s of savedExtras) knownByCode.set(s.code, s)
  for (const s of schemes) knownByCode.set(s.code, s)
  const savedList = [...savedCodes].map(code => knownByCode.get(code)).filter(Boolean)
  const canApply = !token || Boolean(runtime.onboarding?.isVerified)

  const visible = tab === 'saved' ? savedList
    : tab === 'calendar' ? [...schemes].sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''))
      : schemes

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 18 }}>
      <DoubleBezelCard
        title="Scholarship Catalog & Eligibility Match"
        subtitle="Personalized eligibility scoring against your Academic Profile defaults"
        action={<GraduationCap size={19} aria-hidden="true" />}
      >
        <div style={{ display: 'grid', gap: 16 }}>
          <RadixTabs
            value={tab}
            onValueChange={setTab}
            items={[
              { value: 'matched', label: `Best Matches (${schemes.length})` },
              { value: 'saved', label: `Bookmarked (${savedCodes.size})` },
              { value: 'calendar', label: 'Deadline Calendar' },
            ]}
          />

          {error && (
            <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#b91c1c' }}>
              {error}
            </p>
          )}
          {notice && !error && (
            <p role="status" className="cs-muted" style={{ margin: 0, fontSize: 12.5 }}>
              {notice}
            </p>
          )}
          {!canApply && (
            <div className="cs-notice cs-attention" role="status">
              <Lock size={16} />
              <span style={{ flex: 1 }}>
                Scholarship applications remain locked until your institutional onboarding verification is approved by an administrator.
              </span>
              <a className="cs-button cs-small" href="#/onboarding">Verification status</a>
            </div>
          )}

          {loading ? (
            <p className="cs-muted">Computing eligibility scores...</p>
          ) : visible.length === 0 ? (
            <p className="cs-muted" style={{ margin: 0 }}>
              {tab === 'saved'
                ? 'No bookmarked scholarships yet. Select the bookmark icon on any scheme card to save it here.'
                : 'No matching open scholarship schemes available right now.'}
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
              {visible.map(scheme => {
                const isSaved = savedCodes.has(scheme.code)
                const isBusy = busyCodes.has(scheme.code)
                return (
                  <article
                    key={scheme.code}
                    style={{
                      padding: 16,
                      borderRadius: 16,
                      background: 'var(--cs-bg)',
                      border: '1px solid var(--cs-line)',
                      display: 'grid',
                      gap: 10,
                      alignContent: 'space-between',
                    }}
                  >
                    <div style={{ display: 'grid', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className={`cs-status ${scheme.matchScore >= 75 ? 'cs-success' : 'cs-attention'}`}>
                          {scheme.matchScore ?? 70}% Fit
                        </span>
                        <button
                          type="button"
                          className={`cs-icon-button${isSaved ? ' cs-icon-active' : ''}`}
                          aria-label={isSaved ? 'Remove bookmark' : 'Bookmark scheme'}
                          aria-pressed={isSaved}
                          disabled={isBusy}
                          onClick={() => toggleBookmark(scheme.code)}
                        >
                          <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <strong style={{ fontSize: 15.5 }}>{scheme.title}</strong>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--cs-accent-ink)' }}>{scheme.benefit}</span>
                      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--cs-muted)' }}>{scheme.description}</p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--cs-muted)' }}>
                        <Calendar size={13} /> Cutoff: {scheme.deadline} | Seats: {scheme.quotaSeats}
                      </div>
                      {scheme.eligibilityGaps?.length > 0 && (
                        <div style={{ fontSize: 12, color: 'var(--cs-muted)' }}>
                          Note: {scheme.eligibilityGaps[0]}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {!canApply ? (
                        <button
                          type="button"
                          className="cs-button cs-small"
                          disabled
                          aria-disabled="true"
                          title="Your onboarding verification must be approved before applying"
                        >
                          <Lock size={14} /> Apply (Approval Pending)
                        </button>
                      ) : (
                        <a className="cs-button cs-primary cs-small" href={`#/apply?scheme=${encodeURIComponent(scheme.code)}`}>
                          Apply now <ArrowRight size={14} />
                        </a>
                      )}
                      <a className="cs-button cs-small" href={`#/scholarships?scheme=${encodeURIComponent(scheme.code)}`}>
                        Details
                      </a>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </DoubleBezelCard>
    </div>
  )
}
