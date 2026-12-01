/**
 * Clean vector scenario illustrations for empty dashboard panels and tables.
 */
function ScenarioArt({ variant = 'velocity' }) {
  if (variant === 'risk' || variant === 'review') {
    return (
      <svg width="164" height="106" viewBox="0 0 164 106" fill="none" aria-hidden="true">
        <rect x="18" y="14" width="128" height="78" rx="14" fill="var(--cs-tint, #eff6ff)" fillOpacity="0.65" />
        <rect x="34" y="24" width="96" height="58" rx="10" fill="#ffffff" stroke="rgba(15, 23, 42, 0.1)" />
        <path
          d="M82 33L97 39V50C97 60.2 90.6 68.7 82 72C73.4 68.7 67 60.2 67 50V39L82 33Z"
          fill="var(--cs-tint, #eff6ff)"
          stroke="var(--cs-accent, #1d4ed8)"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M76.5 52.5L80.2 56.2L88 47.5"
          stroke="var(--cs-accent-ink, #1e3a8a)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="44" y="34" width="14" height="4" rx="2" fill="rgba(15, 23, 42, 0.12)" />
        <rect x="44" y="43" width="10" height="4" rx="2" fill="rgba(15, 23, 42, 0.08)" />
        <rect x="106" y="34" width="14" height="4" rx="2" fill="rgba(15, 23, 42, 0.12)" />
        <rect x="110" y="43" width="10" height="4" rx="2" fill="rgba(15, 23, 42, 0.08)" />
        <circle cx="30" cy="74" r="5" fill="#ffffff" stroke="var(--cs-accent, #1d4ed8)" strokeWidth="1.5" />
        <circle cx="134" cy="30" r="4" fill="var(--cs-accent, #1d4ed8)" fillOpacity="0.25" />
      </svg>
    )
  }

  if (variant === 'table' || variant === 'committee' || variant === 'agency') {
    return (
      <svg width="164" height="106" viewBox="0 0 164 106" fill="none" aria-hidden="true">
        <rect x="16" y="14" width="132" height="78" rx="14" fill="var(--cs-tint, #eff6ff)" fillOpacity="0.6" />
        <rect x="30" y="22" width="104" height="62" rx="10" fill="#ffffff" stroke="rgba(15, 23, 42, 0.1)" />
        <rect x="42" y="34" width="20" height="20" rx="6" fill="var(--cs-tint, #eff6ff)" stroke="var(--cs-accent, #1d4ed8)" strokeWidth="1.5" />
        <path d="M48 44H56M48 48H53" stroke="var(--cs-accent-ink, #1e3a8a)" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="70" y="36" width="52" height="5" rx="2.5" fill="rgba(15, 23, 42, 0.14)" />
        <rect x="70" y="45" width="34" height="4" rx="2" fill="rgba(15, 23, 42, 0.08)" />
        <line x1="42" y1="62" x2="122" y2="62" stroke="rgba(15, 23, 42, 0.07)" />
        <rect x="42" y="69" width="40" height="5" rx="2.5" fill="rgba(15, 23, 42, 0.09)" />
        <rect x="96" y="68" width="26" height="8" rx="4" fill="var(--cs-tint, #eff6ff)" />
        <circle cx="130" cy="24" r="6" fill="#ffffff" stroke="var(--cs-accent, #1d4ed8)" strokeWidth="1.5" />
      </svg>
    )
  }

  return (
    <svg width="188" height="106" viewBox="0 0 188 106" fill="none" aria-hidden="true">
      <rect x="14" y="12" width="160" height="82" rx="14" fill="var(--cs-tint, #eff6ff)" fillOpacity="0.62" />
      <rect x="26" y="20" width="136" height="66" rx="10" fill="#ffffff" stroke="rgba(15, 23, 42, 0.1)" />
      <line x1="42" y1="32" x2="42" y2="74" stroke="rgba(15, 23, 42, 0.06)" />
      <line x1="76" y1="32" x2="76" y2="74" stroke="rgba(15, 23, 42, 0.06)" />
      <line x1="110" y1="32" x2="110" y2="74" stroke="rgba(15, 23, 42, 0.06)" />
      <line x1="144" y1="32" x2="144" y2="74" stroke="rgba(15, 23, 42, 0.06)" />
      <line x1="36" y1="74" x2="152" y2="74" stroke="rgba(15, 23, 42, 0.1)" />
      <path
        d="M42 66C55 66 61 52 76 52C91 52 97 60 110 46C123 32 132 42 146 34"
        stroke="var(--cs-accent, #1d4ed8)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />
      <circle cx="76" cy="52" r="4" fill="#ffffff" stroke="var(--cs-accent, #1d4ed8)" strokeWidth="2" />
      <circle cx="110" cy="46" r="4" fill="#ffffff" stroke="var(--cs-accent, #1d4ed8)" strokeWidth="2" />
      <circle cx="146" cy="34" r="5" fill="var(--cs-accent, #1d4ed8)" />
    </svg>
  )
}

export default function EmptyScenario({
  variant = 'velocity',
  title,
  description,
  compact = false,
  action = null,
}) {
  return (
    <div className={`gz-empty-scenario${compact ? ' is-compact' : ''}`}>
      <ScenarioArt variant={variant} />
      <div className="gz-empty-copy">
        {title && <strong>{title}</strong>}
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  )
}
