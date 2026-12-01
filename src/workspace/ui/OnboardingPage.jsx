import { useEffect, useId, useState } from 'react'
import { CheckCircle2, CloudUpload, FileCheck2, ShieldCheck } from 'lucide-react'
import { getOnboarding, submitOnboarding } from './accountApi.js'
import { AriaListbox, DoubleBezelCard, RadixProgress, RiskBadge } from './RadixUI.jsx'

const DOC_OPTIONS_BY_ROLE = {
  student: [
    { value: 'STUDENT_ID', label: 'University Student ID Card' },
    { value: 'ADMISSION_LETTER', label: 'Admission / Bonafide Letter' },
    { value: 'MARKSHEET_12TH', label: '12th Board Marksheet' },
    { value: 'INCOME_CERTIFICATE', label: 'Official Income Certificate' },
  ],
  agency: [
    { value: 'CSR_TRUST_DEED', label: 'CSR Registration / Trust Deed' },
    { value: 'AGENCY_MANDATE', label: 'Authorised Signatory Mandate' },
  ],
  reviewer: [
    { value: 'STAFF_ID', label: 'Institutional Staff ID Card' },
    { value: 'APPOINTMENT_LETTER', label: 'Verification Officer Appointment Letter' },
  ],
  committee: [
    { value: 'STAFF_ID', label: 'Institutional Faculty / Committee ID' },
    { value: 'APPOINTMENT_LETTER', label: 'Committee Appointment Order' },
  ],
}

export default function OnboardingPage({ config, runtime, onVerifiedChange }) {
  const token = runtime.token
  const role = config.role || 'student'
  const options = DOC_OPTIONS_BY_ROLE[role] || DOC_OPTIONS_BY_ROLE.student
  const idPrefix = useId()

  const [state, setState] = useState(null)
  const [docType, setDocType] = useState(options[0].value)
  const [declared, setDeclared] = useState({ fullName: runtime.claims?.name || '', department: '', percentage: '', annualIncome: '', organisationName: '', registrationId: '' })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!token) return
    getOnboarding(token)
      .then(data => {
        setState(data)
        if (data?.declaredData) setDeclared(prev => ({ ...prev, ...data.declaredData }))
        onVerifiedChange?.(data)
      })
      .catch(err => setError(err.message))
  }, [token, runtime.epoch])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!token || !file || busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await submitOnboarding(token, {
        file,
        documentType: docType,
        declaredData: {
          ...declared,
          percentage: declared.percentage ? Number(declared.percentage) : undefined,
          annualIncome: declared.annualIncome ? Number(declared.annualIncome) : undefined,
        },
      })
      setState(updated)
      setFile(null)
      onVerifiedChange?.(updated)
      runtime.refresh?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const stepIndex = state?.isVerified ? 100 : ['under_review', 'submitted'].includes(state?.status) ? 70 : state?.status === 'rejected' ? 45 : 25
  const ocr = state?.ocrSummary || {}
  const extracted = ocr?.aiVerification?.extractedFields || {}

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 18 }}>
      <DoubleBezelCard
        title="Onboarding & Identity Verification Gate"
        subtitle="Upload institutional credentials for Multi-Model OCR inspection, ML risk scoring, and Admin activation"
        action={state?.riskScore !== undefined ? <RiskBadge score={state.riskScore} level={state.riskLevel} /> : null}
      >
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <strong>Current Status: </strong>
              <span className={`cs-status ${state?.isVerified ? 'cs-success' : state?.status === 'rejected' ? 'cs-muted' : 'cs-attention'}`}>
                {(state?.status || 'pending').replace('_', ' ').toUpperCase()}
              </span>
            </div>
            <span style={{ fontSize: 12.5, color: 'var(--cs-muted)' }}>Verification readiness: {stepIndex}%</span>
          </div>
          <RadixProgress value={stepIndex} label="Onboarding verification progress" />

          {state?.isVerified && (
            <div className="cs-notice cs-success" role="status">
              <CheckCircle2 size={17} />
              <span>Your account is verified. Full institutional submissions and portal workflows are unlocked.</span>
            </div>
          )}

          {state?.rejectionReason && (
            <div className="cs-notice cs-error" role="alert">
              <strong>Re-upload requested:</strong> {state.rejectionReason}
            </div>
          )}

          <div className="cs-overview-grid">
            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
              <div className="cs-input">
                <label id={`${idPrefix}-doctype-lbl`} htmlFor={`${idPrefix}-doctype`}>Verification document type</label>
                <AriaListbox
                  id={`${idPrefix}-doctype`}
                  labelId={`${idPrefix}-doctype-lbl`}
                  value={docType}
                  options={options}
                  onChange={setDocType}
                />
              </div>

              <div className="cs-input">
                <label htmlFor={`${idPrefix}-fname`}>Legal / Institutional Name</label>
                <input id={`${idPrefix}-fname`} required value={declared.fullName || ''} onChange={e => setDeclared({ ...declared, fullName: e.target.value })} />
              </div>

              {role === 'agency' ? (
                <div className="cs-fields">
                  <div className="cs-input">
                    <label htmlFor={`${idPrefix}-orgname`}>CSR Trust / Agency Name</label>
                    <input id={`${idPrefix}-orgname`} required value={declared.organisationName || ''} onChange={e => setDeclared({ ...declared, organisationName: e.target.value })} />
                  </div>
                  <div className="cs-input">
                    <label htmlFor={`${idPrefix}-reg`}>Trust Registration / GSTIN</label>
                    <input id={`${idPrefix}-reg`} required value={declared.registrationId || ''} onChange={e => setDeclared({ ...declared, registrationId: e.target.value })} />
                  </div>
                </div>
              ) : (
                <div className="cs-fields">
                  <div className="cs-input">
                    <label htmlFor={`${idPrefix}-dept`}>Department / School</label>
                    <input id={`${idPrefix}-dept`} value={declared.department || ''} onChange={e => setDeclared({ ...declared, department: e.target.value })} />
                  </div>
                  {role === 'student' && (
                    <div className="cs-input">
                      <label htmlFor={`${idPrefix}-pct`}>Latest Marks (%)</label>
                      <input id={`${idPrefix}-pct`} type="number" step="0.01" value={declared.percentage || ''} onChange={e => setDeclared({ ...declared, percentage: e.target.value })} />
                    </div>
                  )}
                </div>
              )}

              <div className="cs-input">
                <label htmlFor={`${idPrefix}-file`}>Upload original PDF, PNG, JPEG, or WebP (max 5 MiB)</label>
                <input
                  id={`${idPrefix}-file`}
                  type="file"
                  required
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={e => setFile(e.target.files?.[0] || null)}
                />
              </div>

              {error && <div className="cs-notice cs-error" role="alert">{error}</div>}

              <button type="submit" className="cs-button cs-primary" disabled={!token || !file || busy}>
                <CloudUpload size={16} />
                <span>{busy ? 'Running Multi-Model OCR & AI Check...' : state?.hasDocument ? 'Upload Updated Document' : 'Submit for Verification'}</span>
              </button>
            </form>

            <div style={{ display: 'grid', gap: 12, alignContent: 'start', padding: 16, borderRadius: 16, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileCheck2 size={18} />
                <strong>Multi-Model OCR & AI Inspection Output</strong>
              </div>
              {state?.hasDocument ? (
                <>
                  <div style={{ fontSize: 13 }}>
                    <strong>File:</strong> {state.fileName} ({state.documentType})
                  </div>
                  <div style={{ fontSize: 13 }}>
                    <strong>Engines:</strong> {(ocr.enginesUsed || ['local-fallback']).join(', ')} | Confidence: {Math.round((ocr.aggregateConfidence || 0) * 100)}%
                  </div>
                  <div style={{ fontSize: 13 }}>
                    <strong>AI Consistency:</strong> {ocr?.aiVerification?.consistencyStatus || 'NEEDS_REVIEW'}: {ocr?.aiVerification?.summary || 'Queued for Admin drawer.'}
                  </div>
                  {Object.keys(extracted).length > 0 && (
                    <dl className="cs-record">
                      {Object.entries(extracted).map(([k, v]) => (
                        <div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>
                      ))}
                    </dl>
                  )}
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--cs-muted)' }}>
                  No onboarding document uploaded yet. Upload your official document to trigger automated `pypdfium2`, `Tesseract`, `RapidOCR`, and `Qwen2.5-VL` extraction.
                </p>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--cs-muted)' }}>
                <ShieldCheck size={14} /> Reviewed cleanly inside the Institutional Admin Verification Drawer.
              </div>
            </div>
          </div>
        </div>
      </DoubleBezelCard>
    </div>
  )
}
