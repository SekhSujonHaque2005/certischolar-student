import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, ShieldCheck, Upload, UserCheck } from 'lucide-react'
import { deleteAvatar, fetchAuthBlobUrl, getProfile, updateProfile, uploadAvatar } from './accountApi.js'
import AiDraftButton, { AiFormattedText } from './AiDraftButton.jsx'
import AgentProgress, { useAgentProgress } from './AgentProgress.jsx'
import DropUploadField from './DropUploadField.jsx'
import { AriaListbox, DoubleBezelCard, RadixProgress, RiskBadge } from './RadixUI.jsx'

const CATEGORY_OPTIONS = [
  { value: 'GENERAL', label: 'General' },
  { value: 'EWS', label: 'Economically Weaker Section (EWS)' },
  { value: 'OBC', label: 'Other Backward Class (OBC)' },
  { value: 'SC', label: 'Scheduled Caste (SC)' },
  { value: 'ST', label: 'Scheduled Tribe (ST)' },
]

const EDUCATION_OPTIONS = [
  { value: 'Undergraduate', label: 'Undergraduate' },
  { value: 'Postgraduate', label: 'Postgraduate' },
  { value: 'Doctoral', label: 'Doctoral / Research' },
  { value: 'Diploma', label: 'Diploma' },
]

export default function ProfilePage({ config, runtime, onProfileLoaded }) {
  const token = runtime.token
  const idPrefix = useId()
  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState({})
  const [avatarPreview, setAvatarPreview] = useState('')
  const [advisor, setAdvisor] = useState('')
  const [advisorBusy, setAdvisorBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const advisorSteps = [
    'Review profile completeness metrics',
    'Evaluate academic & income thresholds',
    'Draft tailored eligibility actions',
  ]
  const advisorProgress = useAgentProgress(advisorSteps, advisorBusy, { stepIntervalMs: 1100 })
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(null)
  const [avatarProgress, setAvatarProgress] = useState(null)
  const [avatarDone, setAvatarDone] = useState(null)
  const avatarAbortRef = useRef(null)

  useEffect(() => {
    let active = true
    if (!token) {
      setLoading(false)
      return
    }
    getProfile(token)
      .then(data => {
        if (!active) return
        setProfile(data)
        onProfileLoaded?.(data)
        setForm({
          fullName: data.fullName || '',
          regId: data.regId || '',
          phone: data.phone || '',
          city: data.city || '',
          state: data.state || '',
          bio: data.bio || '',
          department: data.department || '',
          educationLevel: data.educationLevel || 'Undergraduate',
          categoryCode: data.categoryCode || 'GENERAL',
          gender: data.gender || '',
          defaultPercentage: data.defaultPercentage ?? '',
          defaultAnnualIncome: data.defaultAnnualIncome ?? '',
          designation: data.designation || '',
          organisationName: data.organisationName || '',
        })
        if (data.avatarUrl?.startsWith('/api/')) {
          fetchAuthBlobUrl(token, data.avatarUrl)
            .then(url => active && setAvatarPreview(url))
            .catch(() => {})
        } else {
          setAvatarPreview(data.avatarUrl || '')
        }
      })
      .catch(err => active && setStatus({ kind: 'error', text: err.message }))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [token, runtime.epoch, onProfileLoaded])

  async function handleSave(e) {
    e.preventDefault()
    if (!token || saving) return
    setSaving(true)
    setStatus(null)
    try {
      const payload = {
        fullName: form.fullName,
        ...(config.role === 'student' ? { regId: form.regId || '' } : {}),
        phone: form.phone,
        city: form.city,
        state: form.state,
        bio: form.bio,
        department: form.department,
        educationLevel: form.educationLevel,
        categoryCode: form.categoryCode,
        gender: form.gender,
        defaultPercentage: form.defaultPercentage === '' ? null : Number(form.defaultPercentage),
        defaultAnnualIncome: form.defaultAnnualIncome === '' ? null : Number(form.defaultAnnualIncome),
        designation: form.designation,
        organisationName: form.organisationName,
      }
      const updated = await updateProfile(token, payload)
      setProfile(updated)
      onProfileLoaded?.(updated)
      setStatus({ kind: 'success', text: 'Profile saved to institutional directory.' })
    } catch (err) {
      setStatus({ kind: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  async function handleAvatarFile(file) {
    if (!file || !token) return
    avatarAbortRef.current?.abort()
    const controller = new AbortController()
    avatarAbortRef.current = controller
    const started = performance.now()
    setStatus(null)
    setAvatarDone(null)
    setAvatarProgress({ active: true, loaded: 0, total: file.size, percent: 0, speedBps: 0, elapsedSec: 0, stageLabel: 'Uploading photo...' })
    try {
      await uploadAvatar(token, file, {
        onProgress: stats => setAvatarProgress({ ...stats, active: true }),
        signal: controller.signal,
      })
      const nextUrl = URL.createObjectURL(file)
      setAvatarPreview(nextUrl)
      setAvatarDone({ fileName: file.name, durationMs: Math.round(performance.now() - started) })
      setStatus({ kind: 'success', text: 'Profile photo updated.' })
    } catch (err) {
      if (err.name !== 'AbortError') setStatus({ kind: 'error', text: err.message })
    } finally {
      setAvatarProgress(null)
    }
  }

  async function handleRemoveAvatar() {
    if (!token) return
    try {
      await deleteAvatar(token)
      setAvatarPreview('')
      setAvatarDone(null)
      setStatus({ kind: 'success', text: 'Profile photo removed.' })
    } catch (err) {
      setStatus({ kind: 'error', text: err.message })
    }
  }

  const onboarding = profile?.onboarding || {}
  const claims = runtime.claims || {}
  const fallbackName = config.role === 'admin' ? 'Administrator Account' : config.role === 'agency' ? 'CSR Partner Account' : `${config.title} user`
  const displayName = form.fullName || claims.name || fallbackName
  const initials = displayName.slice(0, 2).toUpperCase()
  const isVerified = onboarding.isVerified
  const recordTitle = config.role === 'student'
    ? 'Personal & Academic Record'
    : config.role === 'agency'
      ? 'Partner Representative Record'
      : 'Official Institutional Record'
  const recordSubtitle = config.role === 'student'
    ? 'Persisted details shared cleanly with scholarship matching and eligibility verification'
    : config.role === 'agency'
      ? 'CSR organisation credentials and representative contact details'
      : 'Administrative identity, department assignment, and institutional role record'

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 18 }}>
      {!token && (
        <div className="cs-notice" role="status">
          You are previewing in signed-out mode. Sign in with your institutional account to load and persist profile changes.
        </div>
      )}
      <div className="cs-overview-grid-profile">
        <DoubleBezelCard
          title="Identity & Verification"
          subtitle="Account status, completeness score, and avatar"
          action={<UserCheck size={19} aria-hidden="true" />}
        >
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 20,
                  background: 'var(--cs-tint)',
                  color: 'var(--cs-accent-ink)',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 22,
                  fontWeight: 800,
                  overflow: 'hidden',
                  border: '1px solid var(--cs-line)',
                }}
              >
                {avatarPreview ? (
                  <img src={avatarPreview} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : initials}
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                <strong style={{ fontSize: 18 }}>{displayName}</strong>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`cs-status ${isVerified ? 'cs-success' : 'cs-attention'}`}>
                    {isVerified ? 'Verified account' : onboarding.status?.replace('_', ' ') || 'Pending onboarding'}
                  </span>
                  <span className="cs-pill">{config.role} portal</span>
                  {onboarding.riskScore !== undefined && (
                    <RiskBadge score={onboarding.riskScore} level={onboarding.riskLevel} />
                  )}
                </div>
              </div>
            </div>

            {token && (
              <div style={{ display: 'grid', gap: 10 }}>
                <DropUploadField
                  compact
                  mode="image"
                  label="Profile photo"
                  accept="image/png,image/jpeg,image/webp"
                  maxBytes={3 * 1024 * 1024}
                  previewUrl={avatarPreview}
                  progress={avatarProgress}
                  completedMeta={avatarDone}
                  onFileSelect={handleAvatarFile}
                  onClear={avatarPreview ? handleRemoveAvatar : undefined}
                  onCancelUpload={() => avatarAbortRef.current?.abort()}
                />
                <a className="cs-button cs-small cs-primary" href="#/onboarding" style={{ justifySelf: 'start' }}>
                  <Upload size={14} /> {isVerified ? 'View verification status' : 'Complete verification'}
                </a>
              </div>
            )}

            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <strong>Profile completeness</strong>
                <span>{profile?.profileCompleteness ?? 0}%</span>
              </div>
              <RadixProgress value={profile?.profileCompleteness ?? 0} label="Profile completeness" />
            </div>

            <div style={{ display: 'grid', gap: 8, paddingTop: 6, borderTop: '1px solid var(--cs-line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 13.5 }}>Profile advisor recommendations</strong>
                <AiDraftButton
                  token={token}
                  task="profile_suggestions"
                  label="Analyze profile"
                  plainText={false}
                  context={{
                    name: displayName,
                    department: form.department,
                    cgpa: form.defaultPercentage,
                    annualIncome: form.defaultAnnualIncome,
                    completeness: profile?.profileCompleteness ?? 0,
                  }}
                  onBusyChange={setAdvisorBusy}
                  onDraft={text => setAdvisor(text)}
                  onError={msg => setStatus({ kind: 'error', text: msg })}
                />
              </div>
              {advisorProgress.visible && (
                <AgentProgress
                  steps={advisorSteps}
                  activeIndex={advisorProgress.activeIndex}
                  status={advisorProgress.status}
                  completionMs={advisorProgress.completionMs}
                />
              )}
              {advisor && (
                <div style={{ padding: 12, borderRadius: 12, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)' }}>
                  <AiFormattedText text={advisor} />
                </div>
              )}
            </div>
          </div>
        </DoubleBezelCard>

        <DoubleBezelCard
          title={recordTitle}
          subtitle={recordSubtitle}
          action={<ShieldCheck size={19} aria-hidden="true" />}
        >
          {loading ? (
            <p className="cs-muted">Loading profile...</p>
          ) : (
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
              <div className="cs-fields">
                <div className="cs-input">
                  <label htmlFor={`${idPrefix}-name`}>Full name<span className="cs-required-star" aria-hidden="true">*</span></label>
                  <input id={`${idPrefix}-name`} required value={form.fullName || ''} onChange={e => setForm({ ...form, fullName: e.target.value })} />
                </div>
                {config.role === 'student' && (
                  <div className="cs-input">
                    <label htmlFor={`${idPrefix}-regid`}>Registration number</label>
                    <input id={`${idPrefix}-regid`} placeholder="e.g. 12204819" value={form.regId || ''} onChange={e => setForm({ ...form, regId: e.target.value })} />
                  </div>
                )}
                <div className="cs-input">
                  <label htmlFor={`${idPrefix}-phone`}>Mobile number</label>
                  <input id={`${idPrefix}-phone`} value={form.phone || ''} onChange={e => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="cs-input">
                  <label htmlFor={`${idPrefix}-city`}>City</label>
                  <input id={`${idPrefix}-city`} value={form.city || ''} onChange={e => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="cs-input">
                  <label htmlFor={`${idPrefix}-state`}>State</label>
                  <input id={`${idPrefix}-state`} value={form.state || ''} onChange={e => setForm({ ...form, state: e.target.value })} />
                </div>
                <div className="cs-input">
                  <label htmlFor={`${idPrefix}-dept`}>Department / School</label>
                  <input id={`${idPrefix}-dept`} value={form.department || ''} onChange={e => setForm({ ...form, department: e.target.value })} />
                </div>
                {config.role === 'student' ? (
                  <>
                    <div className="cs-input">
                      <label id={`${idPrefix}-edu-label`} htmlFor={`${idPrefix}-edu`}>Education level</label>
                      <AriaListbox
                        id={`${idPrefix}-edu`}
                        labelId={`${idPrefix}-edu-label`}
                        value={form.educationLevel || 'Undergraduate'}
                        options={EDUCATION_OPTIONS}
                        onChange={val => setForm({ ...form, educationLevel: val })}
                      />
                    </div>
                    <div className="cs-input">
                      <label id={`${idPrefix}-cat-label`} htmlFor={`${idPrefix}-cat`}>Category code</label>
                      <AriaListbox
                        id={`${idPrefix}-cat`}
                        labelId={`${idPrefix}-cat-label`}
                        value={form.categoryCode || 'GENERAL'}
                        options={CATEGORY_OPTIONS}
                        onChange={val => setForm({ ...form, categoryCode: val })}
                      />
                    </div>
                    <div className="cs-input">
                      <label htmlFor={`${idPrefix}-pct`}>Latest marks (%)</label>
                      <input id={`${idPrefix}-pct`} type="number" step="0.01" min="0" max="100" value={form.defaultPercentage ?? ''} onChange={e => setForm({ ...form, defaultPercentage: e.target.value })} />
                    </div>
                    <div className="cs-input">
                      <label htmlFor={`${idPrefix}-inc`}>Annual household income (INR)</label>
                      <input id={`${idPrefix}-inc`} type="number" min="0" value={form.defaultAnnualIncome ?? ''} onChange={e => setForm({ ...form, defaultAnnualIncome: e.target.value })} />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="cs-input">
                      <label htmlFor={`${idPrefix}-desig`}>Official designation</label>
                      <input id={`${idPrefix}-desig`} value={form.designation || ''} onChange={e => setForm({ ...form, designation: e.target.value })} />
                    </div>
                    {config.role === 'agency' && (
                      <div className="cs-input">
                        <label htmlFor={`${idPrefix}-org`}>CSR Organisation / Trust name</label>
                        <input id={`${idPrefix}-org`} value={form.organisationName || ''} onChange={e => setForm({ ...form, organisationName: e.target.value })} />
                      </div>
                    )}
                  </>
                )}

                <div className="cs-input cs-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <label htmlFor={`${idPrefix}-bio`}>Biography / Institutional summary</label>
                    <AiDraftButton
                      token={token}
                      task={config.role === 'agency' ? 'agency_bio' : 'profile_bio'}
                      label="Generate bio"
                      context={{ name: displayName, department: form.department, agencyName: form.organisationName, notes: form.bio }}
                      onDraft={text => setForm({ ...form, bio: text })}
                      onError={msg => setStatus({ kind: 'error', text: msg })}
                    />
                  </div>
                  <textarea
                    id={`${idPrefix}-bio`}
                    rows={3}
                    value={form.bio || ''}
                    onChange={e => setForm({ ...form, bio: e.target.value })}
                  />
                </div>
              </div>

              {status && (
                <div role="status" className={`cs-notice cs-${status.kind}`}>
                  {status.kind === 'success' && <CheckCircle2 size={16} />}
                  <span>{status.text}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="submit" className="cs-button cs-primary" disabled={!token || saving}>
                  {saving ? 'Saving profile...' : 'Save profile'}
                </button>
              </div>
            </form>
          )}
        </DoubleBezelCard>
      </div>
    </div>
  )
}
