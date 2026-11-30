import { useId } from 'react'

/**
 * CertiScholar rising sunburst emblem + wordmark matching certischolar-web header branding.
 */
export default function BrandMark({ subtitle = '' }) {
  const clipId = useId()
  return (
    <span className="cs-brandmark">
      <svg viewBox="0 0 100 100" className="cs-brand-svg" fill="none" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <circle cx="50" cy="50" r="42.5" />
          </clipPath>
        </defs>
        <circle cx="50" cy="50" r="46" fill="#ffffff" />
        <g clipPath={`url(#${clipId})`}>
          <circle cx="50" cy="50" r="43" fill="#ff5a2b" />
          <path d="M18 86 L25 4 L35 4 Z" fill="#171717" />
          <path d="M18 86 L53 4 L67 4 Z" fill="#171717" />
          <path d="M18 86 L83 15 L95 30 Z" fill="#171717" />
          <path d="M18 86 L97 52 L97 67 Z" fill="#171717" />
        </g>
        <circle cx="50" cy="50" r="45.5" stroke="#171717" strokeWidth="5.5" fill="none" />
      </svg>
      <span className="cs-brand-copy">
        <strong>CertiScholar</strong>
        {subtitle && <small>{subtitle}</small>}
      </span>
    </span>
  )
}
