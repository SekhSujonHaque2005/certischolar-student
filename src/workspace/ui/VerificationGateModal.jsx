import { ArrowRight, Lock, ShieldCheck, Upload } from 'lucide-react'
import { RadixDialog } from './RadixUI.jsx'

export default function VerificationGateModal({ open, onOpenChange, onboarding, role }) {
  const status = onboarding?.status || 'pending'
  const isUnderReview = status === 'under_review' || status === 'submitted'
  const isRejected = status === 'rejected'

  const heading = isUnderReview
    ? 'Verification under review'
    : isRejected
      ? 'Document re-upload requested'
      : role === 'agency'
        ? 'Complete CSR authority verification'
        : 'Complete onboarding verification'

  const copy = isUnderReview
    ? 'Your uploaded document has passed automated OCR inspection and is queued for Admin sign-off. Submissions unlock automatically once approved.'
    : isRejected
      ? (onboarding?.rejectionReason || 'Admin requested a clearer scan of your identity or authority document before activating full submission access.')
      : role === 'agency'
        ? 'Verified partner status is required before publishing scholarship opportunities. Upload your CSR trust registration or mandate to begin.'
        : 'Student onboarding verification is required before submitting formal scholarship applications. Upload your institutional ID or admission letter.'

  return (
    <RadixDialog
      open={open}
      onOpenChange={onOpenChange}
      title={heading}
      subtitle="Institutional trust and verification gate"
    >
      <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, background: 'var(--cs-tint)' }}>
          {isUnderReview ? <ShieldCheck size={24} color="var(--cs-accent-ink)" /> : <Lock size={24} color="var(--cs-accent-ink)" />}
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>{copy}</p>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" className="cs-button" onClick={() => onOpenChange(false)}>
            Dismiss
          </button>
          <a
            href="#/onboarding"
            className="cs-button cs-primary"
            onClick={() => onOpenChange(false)}
          >
            <Upload size={15} />
            <span>{isUnderReview ? 'Check verification status' : 'Go to onboarding upload'}</span>
            <ArrowRight size={15} />
          </a>
        </div>
      </div>
    </RadixDialog>
  )
}
