import { useEffect, useState } from 'react'
import { ArrowRight, Bookmark, Calendar, GraduationCap } from 'lucide-react'
import { addShortlist, listShortlist, matchSchemes, removeShortlist } from './ui/accountApi.js'
import { DoubleBezelCard, RadixTabs } from './ui/RadixUI.jsx'

export default function CatalogExplorer({ runtime }) {
  const token = runtime.token
  const [tab, setTab] = useState('matched')
  const [schemes, setSchemes] = useState([])
  const [savedCodes, setSavedCodes] = useState(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      matchSchemes(token),
      token ? listShortlist(token).catch(() => ({ results: [] })) : Promise.resolve({ results: [] }),
    ])
      .then(([matched, saved]) => {
        setSchemes(matched?.results || [])
        setSavedCodes(new Set((saved?.results || []).map(item => item.code)))
      })
      .finally(() => setLoading(false))
  }, [token, runtime.epoch])

  async function toggleBookmark(code) {
    if (!token) return
    const next = new Set(savedCodes)
    if (next.has(code)) {
      await removeShortlist(token, code)
      next.delete(code)
    } else {
      await addShortlist(token, code)
      next.add(code)
    }
    setSavedCodes(next)
  }

  const visible = tab === 'saved' ? schemes.filter(s => savedCodes.has(s.code))
    : tab === 'calendar' ? [...schemes].sort((a, b) => a.deadline.localeCompare(b.deadline))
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

          {loading ? (
            <p className="cs-muted">Computing eligibility scores...</p>
          ) : (
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
              {visible.map(scheme => (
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
                        {scheme.matchScore}% Fit
                      </span>
                      <button
                        type="button"
                        className="cs-icon-button"
                        aria-label={savedCodes.has(scheme.code) ? 'Remove bookmark' : 'Bookmark scheme'}
                        onClick={() => toggleBookmark(scheme.code)}
                      >
                        <Bookmark size={16} fill={savedCodes.has(scheme.code) ? 'currentColor' : 'none'} />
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
                    <a className="cs-button cs-primary cs-small" href={`#/apply?scheme=${encodeURIComponent(scheme.code)}`}>
                      Apply now <ArrowRight size={14} />
                    </a>
                    <a className="cs-button cs-small" href={`#/scholarships?scheme=${encodeURIComponent(scheme.code)}`}>
                      Details
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </DoubleBezelCard>
    </div>
  )
}
