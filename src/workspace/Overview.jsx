import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, FileCheck2, FolderLock, GraduationCap, Lock, ShieldAlert } from 'lucide-react'
import { call } from './api.js'
import { getOnboarding, matchSchemes } from './ui/accountApi.js'
import { DoubleBezelCard } from './ui/RadixUI.jsx'

export default function Overview({ config, runtime }) {
  const token = runtime.token
  const [onboarding, setOnboarding] = useState(null)
  const [topSchemes, setTopSchemes] = useState([])
  const [applications, setApplications] = useState([])

  useEffect(() => {
    matchSchemes(token)
      .then(data => setTopSchemes((data?.results || []).slice(0, 3)))
      .catch(() => setTopSchemes([]))
    if (!token) {
      setOnboarding(null)
      setApplications([])
      return
    }
    getOnboarding(token).then(setOnboarding).catch(() => setOnboarding(null))
    call('listApplications', { token })
      .then(res => setApplications(res.data?.results || []))
      .catch(() => setApplications([]))
  }, [token, runtime.epoch])

  const verified = Boolean(onboarding?.isVerified)
  const canApply = !token || verified
  const latestApp = applications[0]

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 20 }}>
      <DoubleBezelCard>
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
            <div style={{ maxWidth: 640 }}>
              <span className="cs-role-chip" style={{ marginBottom: 8, display: 'inline-block' }}>
                Editorial Daylight Scholar Desk
              </span>
              <h1 style={{ fontFamily: "'Lora', Georgia, serif", fontSize: 'clamp(26px, 3vw, 34px)', fontWeight: 600, lineHeight: 1.15, margin: '4px 0 8px' }}>
                Welcome back, {runtime.claims?.name || 'Scholar'}
              </h1>
              <p style={{ margin: 0, color: 'var(--cs-muted)', fontSize: 15 }}>
                {config.description}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {canApply ? (
                <a className="cs-button cs-primary" href="#/apply">
                  Start Application <ArrowRight size={15} />
                </a>
              ) : (
                <button
                  type="button"
                  className="cs-button cs-primary"
                  disabled
                  aria-disabled="true"
                  title="Your onboarding verification must be approved before applying"
                >
                  <Lock size={15} /> Apply (Approval Pending)
                </button>
              )}
              <a className="cs-button" href="#/scholarships">
                Browse Catalog
              </a>
            </div>
          </div>

          {token && onboarding && (
            <div className={`cs-notice ${verified ? 'cs-success' : 'cs-attention'}`} role="status">
              {verified ? <CheckCircle2 size={18} /> : <ShieldAlert size={18} />}
              <div style={{ flex: 1 }}>
                <strong>{verified ? 'Institutional onboarding verified' : `Onboarding verification: ${(onboarding.status || 'pending').replace('_', ' ')}`}</strong>
                <div style={{ fontSize: 12.5 }}>
                  {verified
                    ? 'Scholarship applications, document checks, and awards are enabled.'
                    : 'Upload your Student ID or Admission Letter for verification to unlock submissions.'}
                </div>
              </div>
              {!verified && (
                <a className="cs-button cs-small cs-primary" href="#/onboarding">Verify now</a>
              )}
            </div>
          )}
        </div>
      </DoubleBezelCard>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <a href="#/applications" className="gz-card-shell" style={{ textDecoration: 'none' }}>
          <div className="gz-card" style={{ padding: 18, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <FileCheck2 size={20} color="var(--cs-accent-ink)" />
              <span className="cs-pill">{token ? `${applications.length} live` : 'Sign in'}</span>
            </div>
            <strong>My Applications</strong>
            <span style={{ fontSize: 12.5, color: 'var(--cs-muted)' }}>
              {latestApp ? `Latest: ${latestApp.applicationNumber} (${latestApp.status})` : 'Track review progress, messages & decisions'}
            </span>
          </div>
        </a>
        <a href="#/vault" className="gz-card-shell" style={{ textDecoration: 'none' }}>
          <div className="gz-card" style={{ padding: 18, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <FolderLock size={20} color="var(--cs-accent-ink)" />
              <span className="cs-pill">{token ? (verified ? 'Verified' : (onboarding?.status || 'Pending')) : 'Vault'}</span>
            </div>
            <strong>Document Vault</strong>
            <span style={{ fontSize: 12.5, color: 'var(--cs-muted)' }}>Saved certificates &amp; verification records</span>
          </div>
        </a>
        <a href="#/scholarships" className="gz-card-shell" style={{ textDecoration: 'none' }}>
          <div className="gz-card" style={{ padding: 18, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <GraduationCap size={20} color="var(--cs-accent-ink)" />
              <span className="cs-pill">{topSchemes.length ? `${topSchemes.length} matched` : 'Catalog'}</span>
            </div>
            <strong>Eligibility Match</strong>
            <span style={{ fontSize: 12.5, color: 'var(--cs-muted)' }}>Live score against open LPU schemes</span>
          </div>
        </a>
      </div>

      {topSchemes.length > 0 && (
        <DoubleBezelCard
          title="Top Recommended Schemes For You"
          subtitle="Ranked by live academic & financial eligibility fit"
          action={<a className="cs-button cs-small" href="#/scholarships">View all</a>}
        >
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))' }}>
            {topSchemes.map(s => (
              <div key={s.code} style={{ padding: 14, borderRadius: 14, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)', display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="cs-status cs-success">{s.matchScore}% Match</span>
                  <span style={{ fontSize: 11.5, color: 'var(--cs-muted)' }}>{s.deadline}</span>
                </div>
                <strong style={{ fontSize: 14.5 }}>{s.title}</strong>
                <span style={{ fontSize: 12.5, color: 'var(--cs-accent-ink)', fontWeight: 700 }}>{s.benefit}</span>
                {!canApply ? (
                  <button
                    type="button"
                    className="cs-button cs-small"
                    disabled
                    aria-disabled="true"
                    title="Your onboarding verification must be approved before applying"
                    style={{ marginTop: 4 }}
                  >
                    <Lock size={13} /> Apply (Approval Pending)
                  </button>
                ) : (
                  <a className="cs-button cs-small cs-primary" href={`#/apply?scheme=${encodeURIComponent(s.code)}`} style={{ marginTop: 4 }}>
                    Apply <ArrowRight size={13} />
                  </a>
                )}
              </div>
            ))}
          </div>
        </DoubleBezelCard>
      )}
    </div>
  )
}
