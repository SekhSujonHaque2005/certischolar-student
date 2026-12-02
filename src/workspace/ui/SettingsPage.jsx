import { useEffect, useId, useState } from 'react'
import { ArrowUpRight, Bell, CheckCircle2, KeyRound, SlidersHorizontal } from 'lucide-react'
import { changePassword, getSettings, updateSettings } from './accountApi.js'
import { AriaListbox, DoubleBezelCard, RadixSwitch } from './RadixUI.jsx'

const LOCALES = [
  { value: 'en', label: 'English (EN)' },
  { value: 'hi', label: 'Hindi (HI)' },
  { value: 'pa', label: 'Punjabi (PA)' },
  { value: 'bn', label: 'Bengali (BN)' },
]

const SCALES = [
  { value: 90, label: 'A- (90%)' },
  { value: 100, label: 'A (100%)' },
  { value: 110, label: 'A+ (110%)' },
]

function authUrlFor(role) {
  try {
    const u = new URL(import.meta.env.VITE_AUTH_PORTAL_URL)
    return new URL(`/login?portal=${encodeURIComponent(role)}`, u.origin).href
  } catch {
    return ''
  }
}

export default function SettingsPage({ config, runtime, signOut, displayPrefs, onDisplayChange }) {
  const token = runtime.token
  const idPrefix = useId()
  const [settings, setSettings] = useState({
    emailNotifications: true,
    inAppNotifications: true,
    deadlineReminders: true,
    locale: 'en',
    fontScale: displayPrefs.fontScale || 100,
    density: displayPrefs.density || 'comfortable',
    reducedMotion: false,
    personalization: true,
  })
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [status, setStatus] = useState(null)
  const [pwStatus, setPwStatus] = useState(null)
  const [saving, setSaving] = useState(false)
  const authUrl = authUrlFor(config.role)

  useEffect(() => {
    let active = true
    if (!token) return
    getSettings(token)
      .then(data => {
        if (!active) return
        setSettings(data)
        onDisplayChange?.({
          fontScale: data.fontScale || 100,
          density: data.density || 'comfortable',
        })
      })
      .catch(() => {})
    return () => { active = false }
  }, [token, runtime.epoch])

  async function patchSetting(partial) {
    const next = { ...settings, ...partial }
    setSettings(next)
    if (partial.fontScale || partial.density) {
      onDisplayChange?.({ fontScale: next.fontScale, density: next.density })
    }
    if (!token) return
    setSaving(true)
    setStatus(null)
    try {
      const saved = await updateSettings(token, partial)
      setSettings(saved)
      setStatus({ kind: 'success', text: 'Workspace preferences synchronized to Core.' })
    } catch (err) {
      setStatus({ kind: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault()
    if (!token) return
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwStatus({ kind: 'error', text: 'New password and confirmation do not match.' })
      return
    }
    setPwStatus(null)
    try {
      await changePassword(token, {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      })
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setPwStatus({ kind: 'success', text: 'Password updated cleanly across Core sessions.' })
    } catch (err) {
      setPwStatus({ kind: 'error', text: err.message })
    }
  }

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 18 }}>
      {!token && (
        <div className="cs-notice" role="status">
          You are previewing settings in signed-out mode. Display choices apply locally; sign in to sync preferences and rotate your password.
        </div>
      )}
      <div className="cs-overview-grid-balanced">
        <DoubleBezelCard
          title="Display, Language & Accessibility"
          subtitle="Persisted preferences synced across your workspace sessions"
          action={<SlidersHorizontal size={19} aria-hidden="true" />}
        >
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="cs-input">
              <label id={`${idPrefix}-lang-label`} htmlFor={`${idPrefix}-lang`}>Preferred portal language</label>
              <AriaListbox
                id={`${idPrefix}-lang`}
                labelId={`${idPrefix}-lang-label`}
                value={settings.locale}
                options={LOCALES}
                onChange={val => patchSetting({ locale: val })}
              />
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Typography scale</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {SCALES.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`cs-button cs-small${settings.fontScale === opt.value ? ' cs-primary' : ''}`}
                    aria-pressed={settings.fontScale === opt.value}
                    onClick={() => patchSetting({ fontScale: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Table and queue density</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {['comfortable', 'compact'].map(mode => (
                  <button
                    key={mode}
                    type="button"
                    className={`cs-button cs-small${settings.density === mode ? ' cs-primary' : ''}`}
                    aria-pressed={settings.density === mode}
                    onClick={() => patchSetting({ density: mode })}
                  >
                    {mode === 'comfortable' ? 'Comfortable' : 'Compact'}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 }}>
              <div>
                <strong style={{ display: 'block', fontSize: 13.5 }}>Reduce motion animations</strong>
                <span style={{ fontSize: 12, color: 'var(--cs-muted)' }}>Minimizes panel transitions across routes</span>
              </div>
              <RadixSwitch
                checked={settings.reducedMotion}
                onCheckedChange={val => patchSetting({ reducedMotion: val })}
                label="Reduce motion animations"
              />
            </div>

            {status && (
              <div role="status" className={`cs-notice cs-${status.kind}`}>
                {status.kind === 'success' && <CheckCircle2 size={16} />}
                <span>{saving ? 'Syncing...' : status.text}</span>
              </div>
            )}
          </div>
        </DoubleBezelCard>

        <DoubleBezelCard
          title="Notifications & Account Security"
          subtitle="Alert delivery channels, password rotation, and institutional SSO"
          action={<Bell size={19} aria-hidden="true" />}
        >
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'grid', gap: 12 }}>
              {[
                { key: 'emailNotifications', title: 'Email alerts', desc: 'Send status updates and SLA warnings to verified email' },
                { key: 'inAppNotifications', title: 'In-app notification bell', desc: 'Show live unread inbox badges in workspace bar' },
                { key: 'deadlineReminders', title: 'Scheme deadline reminders', desc: 'Notify 72 hours before scheme cutoffs' },
              ].map(row => (
                <div key={row.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <strong style={{ display: 'block', fontSize: 13.5 }}>{row.title}</strong>
                    <span style={{ fontSize: 12, color: 'var(--cs-muted)' }}>{row.desc}</span>
                  </div>
                  <RadixSwitch
                    checked={settings[row.key]}
                    onCheckedChange={val => patchSetting({ [row.key]: val })}
                    label={row.title}
                  />
                </div>
              ))}
            </div>

            <form onSubmit={handlePasswordSubmit} style={{ display: 'grid', gap: 10, paddingTop: 12, borderTop: '1px solid var(--cs-line)' }}>
              <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={15} /> Change account password
              </strong>
              <div className="cs-input">
                <label htmlFor={`${idPrefix}-curpw`}>Current password<span className="cs-required-star" aria-hidden="true">*</span></label>
                <input id={`${idPrefix}-curpw`} type="password" required value={pwForm.currentPassword} onChange={e => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
              </div>
              <div className="cs-input">
                <label htmlFor={`${idPrefix}-newpw`}>New password (8+ characters)<span className="cs-required-star" aria-hidden="true">*</span></label>
                <input id={`${idPrefix}-newpw`} type="password" minLength={8} required value={pwForm.newPassword} onChange={e => setPwForm({ ...pwForm, newPassword: e.target.value })} />
              </div>
              <div className="cs-input">
                <label htmlFor={`${idPrefix}-confpw`}>Confirm new password<span className="cs-required-star" aria-hidden="true">*</span></label>
                <input id={`${idPrefix}-confpw`} type="password" minLength={8} required value={pwForm.confirmPassword} onChange={e => setPwForm({ ...pwForm, confirmPassword: e.target.value })} />
              </div>
              {pwStatus && (
                <div role="status" className={`cs-notice cs-${pwStatus.kind}`}>{pwStatus.text}</div>
              )}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                {authUrl && (
                  <a className="cs-button cs-small" href={authUrl} target="_blank" rel="noreferrer">
                    Open Auth Gateway <ArrowUpRight size={14} />
                  </a>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  {runtime.token && signOut}
                  <button type="submit" className="cs-button cs-primary cs-small" disabled={!token}>
                    Update password
                  </button>
                </div>
              </div>
            </form>
          </div>
        </DoubleBezelCard>
      </div>
    </div>
  )
}
