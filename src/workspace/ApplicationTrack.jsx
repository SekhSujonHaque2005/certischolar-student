import { Check, Circle, Dot } from 'lucide-react'
import { label } from './Fields.jsx'

const stages = [
  { title: 'Draft', states: ['DRAFT'] },
  { title: 'Document review', states: ['SUBMITTED', 'DOCUMENTS_PENDING', 'PROCESSING', 'UNDER_REVIEW',
    'NEEDS_REUPLOAD', 'ELIGIBILITY_PENDING'] },
  { title: 'Committee', states: ['COMMITTEE_REVIEW'] },
  { title: 'Decision', states: ['FINAL_AWARDED', 'FINAL_NOT_AWARDED', 'DEFERRED'] },
]

export default function ApplicationTrack({ application }) {
  const active = stages.findIndex(stage => stage.states.includes(application.status))
  if (active < 0) return null
  return <div className="cs-progress-area">
    <div className="cs-progress-title">
      <h3>Current stage</h3><strong>{label(application.status.toLowerCase())}</strong>
    </div>
    <ol className="cs-progress-stages" aria-label="Application workflow">
      {stages.map(({ title }, index) => {
        const Icon = index === active ? Dot : index < active ? Check : Circle
        return <li key={title} aria-current={index === active ? 'step' : undefined}>
          <span><Icon size={15} aria-hidden="true" /></span>{title}
        </li>
      })}
    </ol>
  </div>
}
