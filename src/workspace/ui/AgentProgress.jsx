import { useEffect, useRef, useState } from 'react'
import { Check, Minus, Plus } from 'lucide-react'
import { formatDuration } from './uploadUtils.js'

/**
 * Collapsible multi-step AI / OCR / computation progress card modeled after BoardUI Agent Progress.
 * Introduces steps with a soft stagger, synchronizes the header progress ring with active work,
 * preserves progress while minimized, and exposes completion timing when handing back control.
 */
export default function AgentProgress({
  steps = [],
  activeIndex = 0,
  status = 'running', // 'running' | 'complete' | 'error'
  completionMs = null,
  errorMessage = '',
  defaultMinimized = false,
  className = '',
}) {
  const [minimized, setMinimized] = useState(defaultMinimized)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const total = Math.max(1, steps.length)
  const clampedActive = Math.max(0, Math.min(total - 1, activeIndex))
  const completedCount = status === 'complete' ? total : clampedActive
  const remaining = Math.max(0, total - completedCount)
  const ratio = status === 'complete' ? 1 : completedCount / total

  const radius = 7.5
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - ratio)

  const headerLabel = status === 'complete'
    ? (completionMs != null
        ? `Completed in ${formatDuration(completionMs / 1000)}`
        : 'All steps completed')
    : status === 'error'
      ? `Paused on step ${clampedActive + 1} of ${total}`
      : `${remaining} ${remaining === 1 ? 'step' : 'steps'} left`

  return (
    <section
      className={`gz-agent-progress ${visible ? 'is-visible' : ''} ${className}`.trim()}
      aria-live="polite"
      aria-label="Computation progress"
    >
      <div className="gz-agent-progress-head">
        <div className="gz-agent-progress-title">
          <span className={`gz-agent-ring ${status === 'complete' ? 'is-complete' : status === 'error' ? 'is-error' : ''}`} aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 20 20">
              <circle
                cx="10"
                cy="10"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.16"
                strokeWidth="2.2"
              />
              <circle
                cx="10"
                cy="10"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={status === 'running' && ratio === 0 ? circumference * 0.72 : dashOffset}
                transform="rotate(-90 10 10)"
                className={status === 'running' && ratio === 0 ? 'gz-agent-ring-arc-idle' : 'gz-agent-ring-arc'}
              />
            </svg>
          </span>
          <div className="gz-agent-progress-heading-copy">
            <strong>{headerLabel}</strong>
            {minimized && status === 'running' && steps[clampedActive] && (
              <small>{steps[clampedActive]}</small>
            )}
          </div>
        </div>

        <button
          type="button"
          className="gz-agent-toggle"
          aria-expanded={!minimized}
          aria-label={minimized ? 'Expand computation steps' : 'Minimize computation steps'}
          onClick={() => setMinimized(v => !v)}
        >
          {minimized ? <Plus size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}
        </button>
      </div>

      <div className={`gz-agent-collapse ${minimized ? 'is-minimized' : ''}`}>
        <div className="gz-agent-collapse-inner">
          <ol className="gz-agent-steps">
            {steps.map((stepLabel, idx) => {
              const isDone = status === 'complete' || idx < clampedActive
              const isActive = status === 'running' && idx === clampedActive
              const isError = status === 'error' && idx === clampedActive
              return (
                <li
                  key={`${idx}-${stepLabel}`}
                  className={`gz-agent-step ${isDone ? 'is-done' : isActive ? 'is-active' : isError ? 'is-error' : 'is-pending'}`}
                  style={{ '--step-index': idx }}
                >
                  <span className="gz-agent-step-icon" aria-hidden="true">
                    {isDone ? (
                      <span className="gz-agent-check">
                        <Check size={10} strokeWidth={3} />
                      </span>
                    ) : isActive ? (
                      <svg className="gz-agent-spinner" width="15" height="15" viewBox="0 0 16 16">
                        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2" />
                        <path d="M8 2 A6 6 0 0 1 14 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    ) : (
                      <span className="gz-agent-dot" />
                    )}
                  </span>
                  <span className="gz-agent-step-label">{stepLabel}</span>
                </li>
              )
            })}
          </ol>

          {status === 'error' && errorMessage && (
            <p className="gz-agent-error" role="alert">{errorMessage}</p>
          )}
        </div>
      </div>
    </section>
  )
}

/**
 * Tracks a timed multi-step async computation (OCR, Risk ML, AI ranking/evaluation)
 * so the UI displays synchronized progress while running and completion timing once done.
 */
export function useAgentProgress(steps, running, { holdOnUploadComplete = false, stepIntervalMs = 1700, resetKey = 0 } = {}) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [status, setStatus] = useState('idle') // 'idle' | 'running' | 'complete' | 'error'
  const [completionMs, setCompletionMs] = useState(null)
  const startedAtRef = useRef(null)
  const prevRunningRef = useRef(false)

  useEffect(() => {
    if (resetKey) {
      setStatus('idle')
      setActiveIndex(0)
      setCompletionMs(null)
    }
  }, [resetKey])

  useEffect(() => {
    if (running && !prevRunningRef.current) {
      startedAtRef.current = performance.now()
      setStatus('running')
      setActiveIndex(0)
      setCompletionMs(null)
    } else if (!running && prevRunningRef.current) {
      const elapsed = startedAtRef.current ? Math.round(performance.now() - startedAtRef.current) : null
      setActiveIndex(Math.max(0, steps.length - 1))
      setCompletionMs(elapsed)
      setStatus('complete')
    }
    prevRunningRef.current = running
  }, [running, steps.length])

  useEffect(() => {
    if (!running || steps.length <= 1) return
    const timer = setInterval(() => {
      setActiveIndex(prev => {
        const cap = holdOnUploadComplete ? steps.length - 1 : Math.max(0, steps.length - 1)
        return prev < cap ? prev + 1 : prev
      })
    }, stepIntervalMs)
    return () => clearInterval(timer)
  }, [running, steps.length, holdOnUploadComplete, stepIntervalMs])

  return {
    visible: status === 'running' || status === 'complete' || status === 'error',
    status: status === 'idle' ? 'running' : status,
    activeIndex,
    completionMs,
    setActiveIndex,
    markError: () => setStatus('error'),
    reset: () => {
      setStatus('idle')
      setActiveIndex(0)
      setCompletionMs(null)
    },
  }
}
