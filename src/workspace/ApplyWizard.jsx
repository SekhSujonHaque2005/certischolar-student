import { useEffect, useId, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, CloudUpload, FileCheck2, Lock } from 'lucide-react'
import { call } from './api.js'
import { getOnboarding, getProfile, matchSchemes, uploadDirectDocument } from './ui/accountApi.js'
import AiDraftButton, { AiFormattedText } from './ui/AiDraftButton.jsx'
import AgentProgress, { useAgentProgress } from './ui/AgentProgress.jsx'
import DropUploadField from './ui/DropUploadField.jsx'
import { AriaListbox, DoubleBezelCard, RadixProgress, VerificationGateCard } from './ui/RadixUI.jsx'

const ALL_DOC_TYPES = [
  { value: 'MARKSHEET_12TH', label: '12th Marksheet / Transcript' },
  { value: 'MARKSHEET_10TH', label: '10th Marksheet' },
  { value: 'INCOME_CERTIFICATE', label: 'Annual Income Certificate' },
  { value: 'CASTE_CERTIFICATE', label: 'Category / Caste Certificate' },
  { value: 'RESIDENCE_PROOF', label: 'Domicile / Residence Proof' },
  { value: 'DISABILITY_CERTIFICATE', label: 'Disability Certificate (UDID)' },
  { value: 'ADMISSION_LETTER', label: 'Admission Offer Letter' },
  { value: 'BONAFIDE_CERTIFICATE', label: 'Bonafide Student Certificate' },
  { value: 'BANK_PASSBOOK', label: 'Student Bank Passbook / IFSC' },
  { value: 'RECOMMENDATION_LETTER', label: 'Faculty Recommendation Letter' },
  { value: 'OTHER_DOCUMENT', label: 'Custom / Other Supporting Document' },
]

export default function ApplyWizard({ runtime, onVerificationRequired }) {
  const token = runtime.token
  const idPrefix = useId()
  const [step, setStep] = useState(1)
  const [schemes, setSchemes] = useState([])
  const [selectedCode, setSelectedCode] = useState(runtime.scheme || '')
  const [onboarding, setOnboarding] = useState(() => runtime.onboarding || null)
  const [onboardingReady, setOnboardingReady] = useState(() => !token || Boolean(runtime.onboarding))
  const [form, setForm] = useState({ declaredPercentage: '', declaredAnnualIncome: '', statement: '' })
  const [customResponses, setCustomResponses] = useState({})
  const [application, setApplication] = useState(null)
  const [docType, setDocType] = useState('MARKSHEET_12TH')
  const [customLabel, setCustomLabel] = useState('')
  const [docFile, setDocFile] = useState(null)
  const [docProgress, setDocProgress] = useState(null)
  const [docDone, setDocDone] = useState(null)
  const [customFileProgress, setCustomFileProgress] = useState({})
  const uploadAbortRef = useRef(null)
  const [uploadedDocs, setUploadedDocs] = useState([])
  const [tips, setTips] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const proofSteps = [
    'Upload proof document',
    'Verify MIME & file integrity',
    'Run multi-model OCR extraction',
    'Attach parsed evidence to draft',
  ]
  const submitSteps = [
    'Sync scheme declarations',
    'Validate required documents',
    'Compute eligibility & policy score',
    'Submit application to queue',
  ]
  const proofProgress = useAgentProgress(proofSteps, Boolean(docProgress), { stepIntervalMs: 1300 })
  const submitProgress = useAgentProgress(submitSteps, submitting, { stepIntervalMs: 1200 })

  useEffect(() => {
    if (!token) {
      setOnboardingReady(true)
      return
    }
    Promise.all([matchSchemes(token), getProfile(token), getOnboarding(token)])
      .then(([matchData, prof, ob]) => {
        const list = matchData?.results || []
        setSchemes(list)
        if (!selectedCode && list.length) setSelectedCode(list[0].code)
        if (prof) {
          setForm(prev => ({
            ...prev,
            declaredPercentage: prof.defaultPercentage ?? prev.declaredPercentage,
            declaredAnnualIncome: prof.defaultAnnualIncome ?? prev.declaredAnnualIncome,
          }))
        }
        setOnboarding(ob)
      })
      .catch(() => {})
      .finally(() => setOnboardingReady(true))
  }, [token, runtime.epoch])

  const selectedScheme = schemes.find(s => s.code === selectedCode)
  const schemeReqDocs = Array.isArray(selectedScheme?.requiredDocuments) ? selectedScheme.requiredDocuments : []
  const schemeCustomSteps = Array.isArray(selectedScheme?.customSteps) ? selectedScheme.customSteps : []

  useEffect(() => {
    if (schemeReqDocs.length > 0) {
      const first = schemeReqDocs[0]
      setDocType(first.docType || 'MARKSHEET_12TH')
      setCustomLabel(first.docType === 'OTHER_DOCUMENT' ? (first.customLabel || first.label || '') : '')
    }
  }, [selectedCode])

  async function ensureDraft() {
    if (application) return application
    const res = await call('createApplication', {
      token,
      key: crypto.randomUUID(),
      body: {
        scheme_code: selectedCode,
        declared_percentage: form.declaredPercentage ? Number(form.declaredPercentage) : undefined,
        declared_annual_income: form.declaredAnnualIncome ? Number(form.declaredAnnualIncome) : undefined,
        custom_responses: customResponses,
        submit: false,
      },
    })
    setApplication(res.data)
    return res.data
  }

  async function syncCustomResponsesToDraft(appId) {
    if (!appId || !Object.keys(customResponses).length) return
    const latest = await call('getApplication', { token, params: { application_id: appId } })
    const res = await call('editApplicationDraft', {
      token,
      params: { application_id: appId },
      etag: latest.etag,
      body: { custom_responses: customResponses },
    })
    setApplication(res.data)
  }

  async function handleStep2Next(e) {
    e.preventDefault()
    if (!token || !selectedCode || busy) return
    setBusy(true)
    setError('')
    try {
      const app = await ensureDraft()
      if (Object.keys(customResponses).length > 0 && app.id === application?.id) {
        await syncCustomResponsesToDraft(app.id)
      }
      setStep(3)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleUploadDoc(e) {
    e.preventDefault()
    if (!token || !docFile || busy) return
    uploadAbortRef.current?.abort()
    const controller = new AbortController()
    uploadAbortRef.current = controller
    const started = performance.now()
    setBusy(true)
    setError('')
    setDocDone(null)
    setDocProgress({ active: true, loaded: 0, total: docFile.size, percent: 0, speedBps: 0, elapsedSec: 0, stageLabel: 'Uploading proof...' })
    try {
      const app = await ensureDraft()
      const res = await uploadDirectDocument(token, {
        applicationId: app.id,
        docType,
        customLabel: docType === 'OTHER_DOCUMENT' ? customLabel.trim() : '',
        file: docFile,
        onProgress: stats => setDocProgress({ ...stats, active: true }),
        signal: controller.signal,
      })
      setUploadedDocs(prev => [...prev, res.data?.document || { docType, customLabel, fileName: docFile.name }])
      setDocDone({ fileName: docFile.name, durationMs: Math.round(performance.now() - started) })
      setDocFile(null)
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message)
    } finally {
      setBusy(false)
      setDocProgress(null)
    }
  }

  async function handleCustomFileUpload(fld, pickedFile) {
    if (!token || !pickedFile) return
    const key = fld.key
    setError('')
    setCustomFileProgress(prev => ({
      ...prev,
      [key]: { active: true, loaded: 0, total: pickedFile.size, percent: 0, speedBps: 0, elapsedSec: 0, stageLabel: `Uploading ${fld.label}...` },
    }))
    try {
      const app = await ensureDraft()
      const res = await uploadDirectDocument(token, {
        applicationId: app.id,
        docType: 'OTHER_DOCUMENT',
        customLabel: fld.label || key,
        file: pickedFile,
        onProgress: stats => setCustomFileProgress(prev => ({ ...prev, [key]: { ...stats, active: true } })),
      })
      const doc = res.data?.document || { docType: 'OTHER_DOCUMENT', customLabel: fld.label, fileName: pickedFile.name }
      setUploadedDocs(prev => [...prev, doc])
      setCustomResponses(prev => ({ ...prev, [key]: pickedFile.name }))
    } catch (err) {
      setError(err.message)
    } finally {
      setCustomFileProgress(prev => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  async function handleFinalSubmit() {
    if (!token || busy) return
    if (onboarding && !onboarding.isVerified) {
      onVerificationRequired?.()
      return
    }
    setBusy(true)
    setSubmitting(true)
    setError('')
    try {
      const app = await ensureDraft()
      if (Object.keys(customResponses).length > 0) {
        await syncCustomResponsesToDraft(app.id)
      }
      const detail = await call('getApplication', { token, params: { application_id: app.id } })
      await call('submitApplication', {
        token,
        params: { application_id: app.id },
        etag: detail.etag,
        key: crypto.randomUUID(),
      })
      setDone(true)
      runtime.refresh?.()
    } catch (err) {
      if (err.status === 403 && /onboarding|verification/i.test(err.message || '')) {
        onVerificationRequired?.()
      }
      setError(err.message)
    } finally {
      setBusy(false)
      setSubmitting(false)
    }
  }

  function isChecklistItemUploaded(item) {
    return uploadedDocs.some(d => {
      if (d.docType !== item.docType) return false
      if (item.docType === 'OTHER_DOCUMENT' && (item.customLabel || item.label)) {
        const target = (item.customLabel || item.label).trim().toLowerCase()
        return (d.customLabel || '').trim().toLowerCase() === target
      }
      return true
    })
  }

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 18 }}>
      <DoubleBezelCard
        title="Guided Scholarship Application Wizard"
        subtitle={`Step ${step} of 4: Select Scheme, Declarations & Custom Questions, Upload Proof, Submit`}
        action={
          onboarding && !onboarding.isVerified ? (
            <button type="button" className="cs-button cs-small" onClick={() => onVerificationRequired?.()}>
              <Lock size={14} /> Onboarding unverified
            </button>
          ) : (
            <span className="cs-status cs-success">Verified applicant</span>
          )
        }
      >
        <div style={{ display: 'grid', gap: 18 }}>
          <RadixProgress value={done ? 100 : step * 25} label="Application progress" />

          {token && !onboardingReady ? (
            <p className="cs-muted">Checking profile verification status...</p>
          ) : token && (!onboarding || !onboarding.isVerified) ? (
            <VerificationGateCard
              onboarding={onboarding}
              workflowLabel="applying for any scholarship"
            />
          ) : done ? (
            <div style={{ display: 'grid', gap: 12, padding: 16, borderRadius: 16, background: 'var(--cs-tint)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CheckCircle2 size={22} color="var(--cs-accent-ink)" />
                <strong>Application submitted successfully</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13.5 }}>
                Tracking ID: <strong>{application?.applicationNumber}</strong> ({selectedScheme?.title}). Track review and document status anytime under My Applications.
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <a className="cs-button cs-primary" href="#/applications">Open My Applications</a>
              </div>
            </div>
          ) : (
            <>
              {step === 1 && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div className="cs-input">
                    <label id={`${idPrefix}-scheme-lbl`} htmlFor={`${idPrefix}-scheme`}>Choose open scholarship scheme<span className="cs-required-star" aria-hidden="true">*</span></label>
                    <AriaListbox
                      id={`${idPrefix}-scheme`}
                      labelId={`${idPrefix}-scheme-lbl`}
                      value={selectedCode}
                      options={schemes.map(s => ({ value: s.code, label: `${s.title} (${s.matchScore}% match)` }))}
                      placeholder="Select scheme"
                      onChange={setSelectedCode}
                    />
                  </div>
                  {selectedScheme && (
                    <div style={{ padding: 14, borderRadius: 14, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)', display: 'grid', gap: 8 }}>
                      <strong>{selectedScheme.title}</strong>
                      <span style={{ fontSize: 13 }}>{selectedScheme.benefit} | Cutoff: {selectedScheme.deadline}</span>
                      <span style={{ fontSize: 12.5, color: 'var(--cs-muted)' }}>{selectedScheme.description}</span>
                      {schemeReqDocs.length > 0 && (
                        <small style={{ color: 'var(--cs-accent-ink)', fontWeight: 600 }}>
                          {schemeReqDocs.length} document checklist item(s){schemeCustomSteps.length ? ` · ${schemeCustomSteps.length} custom question step(s)` : ''}
                        </small>
                      )}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="button" className="cs-button cs-primary" disabled={!selectedCode} onClick={() => setStep(2)}>
                      Continue to Declarations <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <form onSubmit={handleStep2Next} style={{ display: 'grid', gap: 16 }}>
                  <div className="cs-fields">
                    <div className="cs-input">
                      <label htmlFor={`${idPrefix}-pct`}>Declared percentage / CGPA equivalent (%)<span className="cs-required-star" aria-hidden="true">*</span></label>
                      <input id={`${idPrefix}-pct`} type="number" step="0.01" min="0" max="100" required value={form.declaredPercentage} onChange={e => setForm({ ...form, declaredPercentage: e.target.value })} />
                    </div>
                    <div className="cs-input">
                      <label htmlFor={`${idPrefix}-inc`}>Annual household income (INR){selectedScheme?.requiresIncomeCert ? <span className="cs-required-star" aria-hidden="true">*</span> : null}</label>
                      <input id={`${idPrefix}-inc`} type="number" min="0" required={Boolean(selectedScheme?.requiresIncomeCert)} value={form.declaredAnnualIncome} onChange={e => setForm({ ...form, declaredAnnualIncome: e.target.value })} />
                    </div>
                  </div>

                  {schemeCustomSteps.map((st, sIdx) => (
                    <div key={st.id || sIdx} style={{ display: 'grid', gap: 12, padding: 14, borderRadius: 14, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)' }}>
                      <div>
                        <strong style={{ display: 'block', fontSize: 14 }}>{st.title}</strong>
                        {st.description && <small style={{ color: 'var(--cs-muted)' }}>{st.description}</small>}
                      </div>
                      {(st.fields || []).map((fld, fIdx) => {
                        const fieldId = `${idPrefix}-cf-${sIdx}-${fIdx}`
                        const val = customResponses[fld.key]
                        if (fld.type === 'checkbox') {
                          return (
                            <label key={fld.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                required={Boolean(fld.required)}
                                onChange={e => setCustomResponses(prev => ({ ...prev, [fld.key]: e.target.checked }))}
                              />
                              <span>{fld.label}{fld.required ? <span className="cs-required-star" aria-hidden="true">*</span> : null}</span>
                            </label>
                          )
                        }
                        if (fld.type === 'select') {
                          return (
                            <div key={fld.key} className="cs-input">
                              <label id={`${fieldId}-lbl`} htmlFor={fieldId}>{fld.label}{fld.required ? <span className="cs-required-star" aria-hidden="true">*</span> : null}</label>
                              <AriaListbox
                                id={fieldId}
                                labelId={`${fieldId}-lbl`}
                                value={val || ''}
                                options={(fld.options || []).map(o => ({ value: o, label: o }))}
                                placeholder="Choose an option"
                                onChange={nextVal => setCustomResponses(prev => ({ ...prev, [fld.key]: nextVal }))}
                              />
                            </div>
                          )
                        }
                        if (fld.type === 'file') {
                          return (
                            <DropUploadField
                              key={fld.key}
                              id={fieldId}
                              compact
                              required={Boolean(fld.required)}
                              label={fld.label}
                              hint={val ? `Attached: ${val}` : 'Drop a PDF or scan, or click to browse'}
                              accept="application/pdf,image/png,image/jpeg,image/webp"
                              maxBytes={10 * 1024 * 1024}
                              progress={customFileProgress[fld.key] || null}
                              completedMeta={val ? { fileName: val } : null}
                              onFileSelect={picked => handleCustomFileUpload(fld, picked)}
                            />
                          )
                        }
                        if (fld.type === 'textarea') {
                          return (
                            <div key={fld.key} className="cs-input">
                              <label htmlFor={fieldId}>{fld.label}{fld.required ? <span className="cs-required-star" aria-hidden="true">*</span> : null}</label>
                              <textarea
                                id={fieldId}
                                rows={3}
                                required={Boolean(fld.required)}
                                placeholder={fld.placeholder || ''}
                                value={val || ''}
                                onChange={e => setCustomResponses(prev => ({ ...prev, [fld.key]: e.target.value }))}
                              />
                            </div>
                          )
                        }
                        return (
                          <div key={fld.key} className="cs-input">
                            <label htmlFor={fieldId}>{fld.label}{fld.required ? <span className="cs-required-star" aria-hidden="true">*</span> : null}</label>
                            <input
                              id={fieldId}
                              type={fld.type === 'number' ? 'number' : fld.type === 'date' ? 'date' : 'text'}
                              required={Boolean(fld.required)}
                              placeholder={fld.placeholder || ''}
                              value={val || ''}
                              onChange={e => setCustomResponses(prev => ({ ...prev, [fld.key]: e.target.value }))}
                            />
                          </div>
                        )
                      })}
                    </div>
                  ))}

                  {submitProgress.visible && (
                    <AgentProgress
                      steps={submitSteps}
                      activeIndex={submitProgress.activeIndex}
                      status={error ? 'error' : submitProgress.status}
                      completionMs={submitProgress.completionMs}
                      errorMessage={error}
                    />
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <button type="button" className="cs-button" onClick={() => setStep(1)}><ArrowLeft size={15} /> Back</button>
                    <button type="submit" className="cs-button cs-primary" disabled={!token || busy}>
                      {busy ? 'Creating draft...' : 'Save Draft & Continue'} <ArrowRight size={15} />
                    </button>
                  </div>
                </form>
              )}

              {step === 3 && (
                <div style={{ display: 'grid', gap: 14 }}>
                  {schemeReqDocs.length > 0 && (
                    <div style={{ display: 'grid', gap: 8, padding: 14, borderRadius: 14, background: '#fff', border: '1px solid var(--cs-line)' }}>
                      <strong style={{ fontSize: 13.5 }}>Required & Recommended Documents Checklist</strong>
                      {schemeReqDocs.map((reqDoc, idx) => {
                        const isUploaded = isChecklistItemUploaded(reqDoc)
                        return (
                          <div key={`${reqDoc.docType}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)', flexWrap: 'wrap' }}>
                            <div style={{ flex: 1, minWidth: 200 }}>
                              <strong style={{ fontSize: 13 }}>{reqDoc.label || reqDoc.docType}</strong>
                              <span style={{ marginLeft: 8 }} className={`cs-status ${reqDoc.required ? 'cs-attention' : ''}`}>
                                {reqDoc.required ? 'Mandatory' : 'Optional'}
                              </span>
                              {reqDoc.reason && (
                                <small style={{ display: 'block', color: 'var(--cs-muted)', marginTop: 2 }}>Why needed: {reqDoc.reason}</small>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span className={`cs-status ${isUploaded ? 'cs-success' : ''}`}>
                                {isUploaded ? 'Uploaded' : 'Pending'}
                              </span>
                              <button
                                type="button"
                                className="cs-button cs-small"
                                onClick={() => {
                                  setDocType(reqDoc.docType || 'OTHER_DOCUMENT')
                                  setCustomLabel(reqDoc.docType === 'OTHER_DOCUMENT' ? (reqDoc.customLabel || reqDoc.label || '') : '')
                                }}
                              >
                                Select
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  <form onSubmit={handleUploadDoc} style={{ display: 'grid', gap: 12, padding: 14, borderRadius: 14, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)' }}>
                    <div className="cs-fields">
                      <div className="cs-input">
                        <label id={`${idPrefix}-doc-lbl`} htmlFor={`${idPrefix}-doc`}>Document proof type</label>
                        <AriaListbox
                          id={`${idPrefix}-doc`}
                          labelId={`${idPrefix}-doc-lbl`}
                          value={docType}
                          options={ALL_DOC_TYPES}
                          onChange={val => {
                            setDocType(val)
                            if (val !== 'OTHER_DOCUMENT') setCustomLabel('')
                          }}
                        />
                      </div>
                      {docType === 'OTHER_DOCUMENT' && (
                        <div className="cs-input">
                          <label htmlFor={`${idPrefix}-clbl`}>Custom Document Title</label>
                          <input
                            id={`${idPrefix}-clbl`}
                            value={customLabel}
                            onChange={e => setCustomLabel(e.target.value)}
                            placeholder="e.g. Prototype Abstract or Portfolio"
                          />
                        </div>
                      )}
                    </div>

                    <DropUploadField
                      id={`${idPrefix}-file`}
                      label="Select or drag & drop PDF, PNG, JPEG, or WebP (max 10 MiB)"
                      hint="Shows live transfer speed, elapsed time, and remaining time during upload"
                      accept="application/pdf,image/png,image/jpeg,image/webp"
                      maxBytes={10 * 1024 * 1024}
                      file={docFile}
                      disabled={busy}
                      progress={docProgress}
                      completedMeta={docDone}
                      onFileSelect={picked => { setError(''); setDocDone(null); proofProgress.reset(); setDocFile(picked) }}
                      onClear={() => { proofProgress.reset(); setDocFile(null) }}
                      onCancelUpload={() => uploadAbortRef.current?.abort()}
                    />

                    {proofProgress.visible && (
                      <AgentProgress
                        steps={proofSteps}
                        activeIndex={docProgress && docProgress.percent < 95 ? 0 : proofProgress.activeIndex}
                        status={error ? 'error' : proofProgress.status}
                        completionMs={proofProgress.completionMs}
                        errorMessage={error}
                      />
                    )}

                    <button type="submit" className="cs-button cs-primary" disabled={!docFile || busy} style={{ justifySelf: 'start' }}>
                      <CloudUpload size={15} /> {busy ? 'Uploading document...' : 'Attach document to draft'}
                    </button>
                  </form>

                  {uploadedDocs.length > 0 && (
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
                      {uploadedDocs.map((d, idx) => (
                        <li key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                          <FileCheck2 size={15} /> <strong>{d.customLabel || d.docType}:</strong> {d.fileName}
                        </li>
                      ))}
                    </ul>
                  )}

                  {submitProgress.visible && (
                    <AgentProgress
                      steps={submitSteps}
                      activeIndex={submitProgress.activeIndex}
                      status={error ? 'error' : submitProgress.status}
                      completionMs={submitProgress.completionMs}
                      errorMessage={error}
                    />
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <button type="button" className="cs-button" onClick={() => setStep(2)}><ArrowLeft size={15} /> Back</button>
                    <button type="button" className="cs-button cs-primary" onClick={() => setStep(4)}>
                      Review & Statement <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div className="cs-input">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <label htmlFor={`${idPrefix}-stmt`}>Statement of purpose / financial context</label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <AiDraftButton
                          token={token}
                          task="application_tips"
                          label="Application tips"
                          plainText={false}
                          context={{ schemeTitle: selectedScheme?.title, cgpa: form.declaredPercentage }}
                          onDraft={setTips}
                        />
                        <AiDraftButton
                          token={token}
                          task="student_statement"
                          label="Draft statement"
                          context={{ name: runtime.claims?.name, schemeTitle: selectedScheme?.title, cgpa: form.declaredPercentage, notes: form.statement }}
                          onDraft={text => setForm({ ...form, statement: text })}
                        />
                      </div>
                    </div>
                    <textarea id={`${idPrefix}-stmt`} rows={4} value={form.statement} onChange={e => setForm({ ...form, statement: e.target.value })} placeholder="Summarize your academic focus and why this scholarship supports your study plan..." />
                  </div>

                  {tips && (
                    <div style={{ padding: 12, borderRadius: 12, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)' }}>
                      <AiFormattedText text={tips} style={{ fontSize: 12.5 }} />
                    </div>
                  )}

                  {submitProgress.visible && (
                    <AgentProgress
                      steps={submitSteps}
                      activeIndex={submitProgress.activeIndex}
                      status={error ? 'error' : submitProgress.status}
                      completionMs={submitProgress.completionMs}
                      errorMessage={error}
                    />
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <button type="button" className="cs-button" onClick={() => setStep(3)}><ArrowLeft size={15} /> Back</button>
                    <button type="button" className="cs-button cs-primary" disabled={busy} onClick={handleFinalSubmit}>
                      {busy ? 'Submitting...' : 'Submit Application'} <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}
              {error && <div className="cs-notice cs-error" role="alert">{error}</div>}
            </>
          )}
        </div>
      </DoubleBezelCard>
    </div>
  )
}
