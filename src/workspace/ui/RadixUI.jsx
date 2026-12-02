import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as Dialog from '@radix-ui/react-dialog'
import * as Progress from '@radix-ui/react-progress'
import * as Switch from '@radix-ui/react-switch'
import * as Tabs from '@radix-ui/react-tabs'
import { Check, ChevronDown, Lock, ShieldAlert, X } from 'lucide-react'
import './bezel.css'

export function DoubleBezelCard({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`gz-card-shell ${className}`}>
      <div className="gz-card">
        {(title || subtitle || action) && (
          <header className="gz-card-head">
            <div>
              {title && <h2>{title}</h2>}
              {subtitle && <p>{subtitle}</p>}
            </div>
            {action}
          </header>
        )}
        <div className="gz-card-body">{children}</div>
      </div>
    </section>
  )
}

export function AriaListbox({
  id,
  labelId,
  value = '',
  options = [],
  placeholder = 'Select an option',
  disabled = false,
  onChange,
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [typeahead, setTypeahead] = useState('')
  const [coords, setCoords] = useState({ top: 0, bottom: null, left: 0, width: 220 })
  const wrapRef = useRef(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const listId = useId()

  const selected = options.find(opt => String(opt.value) === String(value))

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    function syncRect() {
      const rect = triggerRef.current.getBoundingClientRect()
      const estHeight = Math.min(260, Math.max(52, options.length * 40 + 14))
      const spaceBelow = window.innerHeight - rect.bottom - 12
      const openUpward = spaceBelow < estHeight && rect.top > estHeight + 12
      setCoords(
        openUpward
          ? { top: null, bottom: window.innerHeight - rect.top + 6, left: rect.left, width: rect.width }
          : { top: rect.bottom + 6, bottom: null, left: rect.left, width: rect.width },
      )
    }
    syncRect()
    window.addEventListener('scroll', syncRect, true)
    window.addEventListener('resize', syncRect)
    return () => {
      window.removeEventListener('scroll', syncRect, true)
      window.removeEventListener('resize', syncRect)
    }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    function onOutside(e) {
      if (
        wrapRef.current && !wrapRef.current.contains(e.target)
        && (!menuRef.current || !menuRef.current.contains(e.target))
      ) {
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onOutside)
    return () => window.removeEventListener('mousedown', onOutside)
  }, [open])

  function selectIndex(idx) {
    const chosen = options[idx]
    if (!chosen) return
    onChange?.(chosen.value)
    setOpen(false)
  }

  function handleKeyDown(e) {
    if (disabled) return
    if (!open && ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      const idx = Math.max(0, options.findIndex(o => String(o.value) === String(value)))
      setActiveIndex(idx)
      setOpen(true)
      return
    }
    if (!open) return
    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex(i => (i + 1) % Math.max(1, options.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex(i => (i - 1 + Math.max(1, options.length)) % Math.max(1, options.length))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActiveIndex(Math.max(0, options.length - 1))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      selectIndex(activeIndex)
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const next = (typeahead + e.key).toLowerCase()
      setTypeahead(next)
      const hit = options.findIndex(o => o.label.toLowerCase().startsWith(next))
      if (hit >= 0) setActiveIndex(hit)
      setTimeout(() => setTypeahead(''), 700)
    }
  }

  return (
    <div className="gz-listbox-wrap" ref={wrapRef}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="gz-listbox-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-labelledby={labelId ? `${labelId} ${id}` : undefined}
        disabled={disabled}
        onClick={() => {
          if (disabled) return
          if (!open) {
            const idx = Math.max(0, options.findIndex(o => String(o.value) === String(value)))
            setActiveIndex(idx)
          }
          setOpen(v => !v)
        }}
        onKeyDown={handleKeyDown}
      >
        <span>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && createPortal(
        <ul
          ref={menuRef}
          id={listId}
          role="listbox"
          className="gz-listbox-menu"
          style={{
            ...(coords.top !== null ? { top: coords.top } : { bottom: coords.bottom }),
            left: coords.left,
            width: coords.width,
          }}
          aria-activedescendant={`${listId}-opt-${activeIndex}`}
        >
          {options.map((opt, idx) => {
            const isSelected = String(opt.value) === String(value)
            return (
              <li
                key={String(opt.value)}
                id={`${listId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                className={`gz-listbox-option${idx === activeIndex ? ' is-active' : ''}`}
                onMouseDown={e => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectIndex(idx)}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={15} aria-hidden="true" />}
              </li>
            )
          })}
        </ul>,
        wrapRef.current?.closest('.cs-shell') || document.body
      )}
    </div>
  )
}

export function RadixDialog({ open, onOpenChange, title, subtitle, drawer = false, children }) {
  const anchorRef = useRef(null)
  const [container, setContainer] = useState(null)

  useLayoutEffect(() => {
    setContainer(anchorRef.current?.closest('.cs-shell') || document.body)
  }, [open])

  return (
    <>
      <span ref={anchorRef} hidden aria-hidden="true" />
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal container={container || undefined}>
          <Dialog.Overlay className="gz-dialog-overlay" />
          <Dialog.Content
            className={drawer ? 'gz-drawer-content' : 'gz-dialog-content'}
            onPointerDownOutside={e => {
              if (e.target instanceof Element && e.target.closest('.gz-listbox-menu')) {
                e.preventDefault()
              }
            }}
            onInteractOutside={e => {
              if (e.target instanceof Element && e.target.closest('.gz-listbox-menu')) {
                e.preventDefault()
              }
            }}
          >
            <div className="gz-drawer-inner">
              <header className="gz-card-head">
                <div>
                  <Dialog.Title asChild>
                    <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{title}</h2>
                  </Dialog.Title>
                  {subtitle && (
                    <Dialog.Description asChild>
                      <p style={{ marginTop: 2, fontSize: 13, color: 'var(--cs-muted)' }}>{subtitle}</p>
                    </Dialog.Description>
                  )}
                </div>
                <Dialog.Close asChild>
                  <button type="button" className="cs-icon-button" aria-label="Close panel">
                    <X size={18} />
                  </button>
                </Dialog.Close>
              </header>
              <div className="gz-drawer-body">{children}</div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}

export function RadixSwitch({ id, checked, onCheckedChange, label, disabled = false }) {
  return (
    <Switch.Root
      id={id}
      className="gz-switch-root"
      checked={Boolean(checked)}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={label}
    >
      <Switch.Thumb className="gz-switch-thumb" />
    </Switch.Root>
  )
}

export function RadixProgress({ value = 0, label = 'Completion' }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <Progress.Root className="gz-progress-root" value={safe} aria-label={label}>
      <Progress.Indicator className="gz-progress-indicator" style={{ transform: `translateX(-${100 - safe}%)` }} />
    </Progress.Root>
  )
}

export function RadixTabs({ value, onValueChange, items = [], children }) {
  return (
    <Tabs.Root value={value} onValueChange={onValueChange}>
      <Tabs.List className="gz-tabs-list">
        {items.map(item => (
          <Tabs.Trigger key={item.value} value={item.value} className="gz-tabs-trigger">
            {item.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {children}
    </Tabs.Root>
  )
}

export function RiskBadge({ score = 0, level = 'LOW' }) {
  const safeLevel = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(level) ? level : 'LOW'
  return (
    <span className={`gz-risk-badge gz-risk-${safeLevel}`}>
      <ShieldAlert size={13} aria-hidden="true" />
      <span>{safeLevel} ({score}/100)</span>
    </span>
  )
}

export function VerificationGateCard({ onboarding, workflowLabel = 'using this workspace workflow', onboardingHref = '#/onboarding' }) {
  const statusLabel = (onboarding?.status || 'pending').replace(/_/g, ' ').toUpperCase()
  const isWaitingReview = ['submitted', 'under_review'].includes(onboarding?.status)
  return (
    <div style={{ display: 'grid', gap: 14, padding: 20, borderRadius: 16, background: 'var(--cs-bg)', border: '1px solid var(--cs-line)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="gz-dropzone-icon" aria-hidden="true">
            <Lock size={18} />
          </span>
          <div>
            <strong style={{ display: 'block', fontSize: 15 }}>Profile Verification Required</strong>
            <span style={{ fontSize: 12.5, color: 'var(--cs-muted)' }}>
              Account verification must be approved before {workflowLabel}.
            </span>
          </div>
        </div>
        <span className={`cs-status ${onboarding?.status === 'rejected' ? 'cs-muted' : 'cs-attention'}`}>
          {statusLabel}
        </span>
      </div>
      {onboarding?.rejectionReason && (
        <div className="cs-notice cs-error" role="alert">
          <strong>Action needed:</strong> {onboarding.rejectionReason}
        </div>
      )}
      <p style={{ margin: 0, fontSize: 13.5, color: 'var(--cs-ink)' }}>
        {isWaitingReview
          ? 'Your onboarding verification document has been submitted and is awaiting administrator review. Once approved, this workflow unlocks automatically.'
          : 'Upload your required institutional verification document under Verification so an administrator can activate full access for your account.'}
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <a className="cs-button cs-primary" href={onboardingHref}>
          {isWaitingReview ? 'View Verification Status' : 'Complete Profile Verification'}
        </a>
        <a className="cs-button" href="#/profile">Open Profile</a>
      </div>
    </div>
  )
}
