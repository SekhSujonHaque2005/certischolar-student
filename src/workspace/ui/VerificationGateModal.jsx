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
        ? 'Verify partner organization account'
        : 'Complete account verification'

  const copy = isUnderReview
    ? 'Your uploaded document has been read and checked automatically, and is now waiting for administrator approval. Full access unlocks as soon as it is approved.'
    : isRejected
      ? (onboarding?.rejectionReason || 'An administrator requested a clearer copy of your document before activating full account access.')
      : role === 'agency'
        ? 'Your organization account must be verified before you can publish scholarships. Upload your registration certificate or official authorization letter to get started.'
        : 'Your student account must be verified before you can submit scholarship applications. Upload your student ID card or admission letter.'

  return (
    <RadixDialog
      open={open}
      onOpenChange={onOpenChange}
      title={heading}
      subtitle="Account verification status"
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
