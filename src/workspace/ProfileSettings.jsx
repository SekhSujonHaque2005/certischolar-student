import { motion } from 'framer-motion'
import { ArrowUpRight, ShieldCheck, SlidersHorizontal, UserCheck } from 'lucide-react'
import { Notice } from './Resources.jsx'

const EASE = [0.22, 1, 0.36, 1]
const SCALES = [
  { value: 90, label: 'A-', hint: '90%' },
  { value: 100, label: 'A', hint: '100%' },
  { value: 110, label: 'A+', hint: '110%' },
]

function authSettingsUrl(role) {
  try {
    const url = new URL(import.meta.env.VITE_AUTH_PORTAL_URL)
    if (url.protocol !== 'https:' || url.username || url.password) return ''
    return new URL(`/login?portal=${encodeURIComponent(role)}`, url.origin).href
  } catch {
    return ''
  }
}

export default function ProfileSettings({ config, runtime, signOut, displayPrefs, onDisplayChange }) {
  const claims = runtime.claims || {}
  const displayName = claims.name || claims.email || `${config.title} preview`
  const initials = (claims.name || claims.email || config.role || 'CS').slice(0, 2).toUpperCase()
  const authUrl = authSettingsUrl(config.role)
  const extraSlug = config.sections.find(section => ['preferences', 'settings'].includes(section.slug))

  return (
    <div className="cs-section">
      <div className="cs-overview-grid">
        <motion.section
          className="cs-panel"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
        >
          <header className="cs-panel-title">
            <div>
              <h2>Account and role identity</h2>
              <p>Session profile verified by CertiScholar Auth</p>
            </div>
            <UserCheck size={19} aria-hidden="true" />
          </header>
          <div className="cs-resource">
            <div className="cs-profile-hero">
              <span className="cs-profile-avatar" aria-hidden="true">{initials}</span>
              <div>
                <strong>{displayName}</strong>
                <div className="cs-profile-badges">
                  <span className="cs-status cs-success">{config.role} portal</span>
                  <span className="cs-pill">{claims.tenant_id || 'Lovely Professional University'}</span>
                </div>
              </div>
            </div>

            <dl className="cs-record">
              <div>
                <dt>Session status</dt>
                <dd>{runtime.token ? 'Authenticated workspace session' : 'Local preview mode (sign-in required for live records)'}</dd>
              </div>
              <div>
                <dt>Primary role</dt>
                <dd>{claims.primary_role || config.role}</dd>
              </div>
              <div>
                <dt>Institution tenant</dt>
                <dd>{claims.tenant_id || 'Lovely Professional University'}</dd>
              </div>
              <div>
                <dt>Account email or subject</dt>
                <dd>{claims.email || claims.sub || 'Signed-in identity appears here'}</dd>
              </div>
            </dl>

            <div className="cs-profile-actions">
              {authUrl && (
                <a className="cs-button cs-primary" href={authUrl} target="_blank" rel="noreferrer">
                  Manage security in Auth <ArrowUpRight size={15} />
                </a>
              )}
              {extraSlug && (
                <a className="cs-button" href={`#/${extraSlug.slug}`}>
                  Open {extraSlug.title}
                </a>
              )}
              {runtime.token && signOut}
            </div>
          </div>
        </motion.section>

        <motion.section
          className="cs-panel"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06, ease: EASE }}
        >
          <header className="cs-panel-title">
            <div>
              <h2>Workspace settings</h2>
              <p>Accessibility scale and layout density</p>
            </div>
            <SlidersHorizontal size={19} aria-hidden="true" />
          </header>
          <div className="cs-resource">
            <div className="cs-setting-group">
              <div className="cs-setting-head">
                <strong>Text size</strong>
                <span className="cs-help">Matches public site typography scale</span>
              </div>
              <div className="cs-scale-pills" role="group" aria-label="Workspace text size">
                {SCALES.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    className={`cs-button cs-small${displayPrefs.fontScale === option.value ? ' cs-primary' : ''}`}
                    aria-pressed={displayPrefs.fontScale === option.value}
                    onClick={() => onDisplayChange({ ...displayPrefs, fontScale: option.value })}
                  >
                    {option.label} ({option.hint})
                  </button>
                ))}
              </div>
            </div>

            <div className="cs-setting-group">
              <div className="cs-setting-head">
                <strong>Layout density</strong>
                <span className="cs-help">Adjusts card padding across tables and queues</span>
              </div>
              <div className="cs-scale-pills" role="group" aria-label="Layout density">
                {['comfortable', 'compact'].map(mode => (
                  <button
                    key={mode}
                    type="button"
                    className={`cs-button cs-small${displayPrefs.density === mode ? ' cs-primary' : ''}`}
                    aria-pressed={displayPrefs.density === mode}
                    onClick={() => onDisplayChange({ ...displayPrefs, density: mode })}
                  >
                    {mode === 'comfortable' ? 'Comfortable' : 'Compact'}
                  </button>
                ))}
              </div>
            </div>

            <Notice kind="success">
              <ShieldCheck size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 6 }} />
              Display preferences save automatically in this browser for your {config.role} workspace.
            </Notice>
          </div>
        </motion.section>
      </div>
    </div>
  )
}
