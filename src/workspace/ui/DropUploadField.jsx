import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, CloudUpload, FileImage, FileSpreadsheet, FileText, Trash2, Upload, X } from 'lucide-react'
import { formatBytes, formatDuration, formatSpeed } from './uploadUtils.js'

function matchesAccept(file, accept) {
  if (!accept) return true
  const allowed = accept.split(',').map(part => part.trim().toLowerCase()).filter(Boolean)
  if (!allowed.length) return true
  const fileMime = (file.type || '').toLowerCase()
  const fileName = (file.name || '').toLowerCase()
  return allowed.some(rule => {
    if (rule.startsWith('.')) return fileName.endsWith(rule)
    if (rule.endsWith('/*')) return fileMime.startsWith(rule.slice(0, -1))
    return fileMime === rule
  })
}

function extensionFor(fileName = '') {
  return String(fileName).split('.').pop()?.toLowerCase() ?? ''
}

function formatAllowedExtensions(accept = '', mode = 'document') {
  const parts = accept.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  const exts = []
  for (const p of parts) {
    if (p === 'application/pdf' || p === '.pdf') exts.push('PDF')
    else if (p === 'image/png' || p === '.png') exts.push('PNG')
    else if (p === 'image/jpeg' || p === '.jpg' || p === '.jpeg') exts.push('JPG')
    else if (p === 'image/webp' || p === '.webp') exts.push('WEBP')
    else if (p === '.xlsx' || p.includes('spreadsheet')) exts.push('XLSX')
    else if (p.startsWith('.')) exts.push(p.slice(1).toUpperCase())
  }
  const unique = [...new Set(exts)]
  if (unique.length) return unique.join(', ')
  return mode === 'image' ? 'PNG, JPG, WEBP' : 'PDF, PNG, JPG, WEBP'
}

function DefaultFileIcon({ file, mode }) {
  const ext = extensionFor(file?.name)
  if (ext === 'xlsx' || ext === 'csv') return <FileSpreadsheet size={20} aria-hidden="true" />
  if (mode === 'image' || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return <FileImage size={20} aria-hidden="true" />
  return <FileText size={20} aria-hidden="true" />
}

/** Drives Transitions.dev stagger-reveal states defined in bezel.css. */
function useStaggerState(active) {
  const [prevActive, setPrevActive] = useState(active)
  const [hiding, setHiding] = useState(false)

  if (prevActive !== active) {
    setPrevActive(active)
    setHiding(!active)
  }

  useEffect(() => {
    if (!hiding) return undefined
    const timer = setTimeout(() => setHiding(false), 200)
    return () => clearTimeout(timer)
  }, [hiding])

  return active ? 'shown' : hiding ? 'hiding' : 'hidden'
}

function staggerClass(state) {
  return `t-stagger ${state === 'shown' ? 'is-shown' : state === 'hiding' ? 'is-hiding' : ''}`.trim()
}

/** Rounded-rect SVG path beginning at top-center and running clockwise. */
function ringPath(width, height, inset, radius) {
  const safeW = Math.max(40, width)
  const safeH = Math.max(40, height)
  const r = Math.min(radius, Math.floor((safeW - inset * 2) / 2), Math.floor((safeH - inset * 2) / 2))
  const x0 = inset
  const y0 = inset
  const x1 = safeW - inset
  const y1 = safeH - inset
  const arc = (endX, endY) => `A ${r} ${r} 0 0 1 ${endX} ${endY}`

  return [
    `M ${safeW / 2} ${y0}`,
    `H ${x1 - r}`,
    arc(x1, y0 + r),
    `V ${y1 - r}`,
    arc(x1 - r, y1),
    `H ${x0 + r}`,
    arc(x0, y1 - r),
    `V ${y0 + r}`,
    arc(x0 + r, y0),
    'Z',
  ].join(' ')
}

export default function DropUploadField({
  id,
  label,
  hint,
  accept = 'application/pdf,image/png,image/jpeg,image/webp',
  maxBytes = 10 * 1024 * 1024,
  mode = 'document',
  file = null,
  previewUrl = '',
  onFileSelect,
  onClear,
  progress = null,
  onCancelUpload,
  completedMeta = null,
  disabled = false,
  required = false,
  compact = false,
}) {
  const generatedId = useId()
  const inputId = id || `${generatedId}-file`
  const inputRef = useRef(null)
  const boxRef = useRef(null)
  const rejectTimerRef = useRef(null)

  const [dragging, setDragging] = useState(false)
  const [localError, setLocalError] = useState('')
  const [objectUrl, setObjectUrl] = useState('')
  const [box, setBox] = useState({ width: 520, height: compact ? 124 : 164 })
  const [lastFileMeta, setLastFileMeta] = useState(null)

  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setBox({ width, height })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => () => {
    if (rejectTimerRef.current) clearTimeout(rejectTimerRef.current)
  }, [])

  useEffect(() => {
    if (file) {
      setLastFileMeta({ name: file.name, size: file.size })
    }
  }, [file])

  useEffect(() => {
    if (file && file.type?.startsWith('image/')) {
      const url = URL.createObjectURL(file)
      setObjectUrl(url)
      return () => URL.revokeObjectURL(url)
    }
    setObjectUrl('')
    return undefined
  }, [file])

  const shownPreview = objectUrl || previewUrl
  const isUploading = Boolean(progress && (progress.active || progress.percent < 100))
  const isCompleteFlash = Boolean(!isUploading && completedMeta)
  const showRing = isUploading
  const pct = Math.max(0, Math.min(100, Math.round(progress?.percent ?? (isCompleteFlash ? 100 : 0))))

  const activeFile = file || lastFileMeta
  const idleReveal = useStaggerState(!isUploading && !file && !(mode === 'image' && shownPreview))
  const uploadReveal = useStaggerState(isUploading || Boolean(file && !(mode === 'image' && shownPreview)))

  function showRejection(message) {
    setLocalError(message)
    if (rejectTimerRef.current) clearTimeout(rejectTimerRef.current)
    rejectTimerRef.current = setTimeout(() => setLocalError(''), 3200)
  }

  function acceptCandidate(candidate) {
    if (!candidate || disabled || isUploading) return
    setLocalError('')
    if (!candidate.size || candidate.size > maxBytes) {
      showRejection(`That file is larger than ${formatBytes(maxBytes)}`)
      return
    }
    if (!matchesAccept(candidate, accept)) {
      showRejection(
        mode === 'image'
          ? 'Only PNG, JPG, or WEBP image files are supported'
          : `Only ${formatAllowedExtensions(accept, mode)} files are supported`,
      )
      return
    }
    onFileSelect?.(candidate)
  }

  function handleDrop(event) {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    if (disabled || isUploading) return
    const dropped = event.dataTransfer?.files?.[0]
    if (dropped) acceptCandidate(dropped)
  }

  function handleInputChange(event) {
    const picked = event.target.files?.[0]
    if (picked) acceptCandidate(picked)
    event.target.value = ''
  }

  function openPicker() {
    if (disabled || isUploading) return
    inputRef.current?.click()
  }

  const progressPath = ringPath(box.width, box.height, 1, 15)
  const allowedLabel = formatAllowedExtensions(accept, mode)
  const showImagePreview = Boolean(mode === 'image' && shownPreview && !isUploading)

  return (
    <div className={`cs-input ${compact ? 'gz-drop-compact' : ''}`}>
      {label && (
        <label htmlFor={inputId}>
          {label}
          {required ? <span className="cs-required-star" aria-hidden="true">*</span> : null}
        </label>
      )}

      <div
        ref={boxRef}
        role="button"
        tabIndex={disabled || isUploading ? -1 : 0}
        aria-disabled={disabled || isUploading}
        aria-label={label || 'Upload a file'}
        className={[
          'gz-file-surface',
          dragging ? 'is-dragging' : '',
          isUploading ? 'is-busy' : '',
          disabled ? 'is-disabled' : '',
        ].filter(Boolean).join(' ')}
        onClick={openPicker}
        onKeyDown={e => {
          if (!disabled && !isUploading && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            openPicker()
          }
        }}
        onDragEnter={e => {
          e.preventDefault()
          if (!disabled && !isUploading) setDragging(true)
        }}
        onDragOver={e => {
          e.preventDefault()
          if (!disabled && !isUploading && !dragging) setDragging(true)
        }}
        onDragLeave={e => {
          e.preventDefault()
          if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false)
        }}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          disabled={disabled || isUploading}
          className="gz-sr-only"
          tabIndex={-1}
          onChange={handleInputChange}
        />

        {/* Dashed border layer when not actively uploading */}
        <div
          aria-hidden="true"
          className={`gz-file-dashed ${showRing ? 'is-hidden' : ''}`}
        />

        {/* BoardUI SVG perimeter progress indicator */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${box.width} ${box.height}`}
          preserveAspectRatio="none"
          className={`gz-file-ring ${showRing ? 'is-visible' : ''}`}
        >
          <rect
            x={1}
            y={1}
            width={Math.max(10, box.width - 2)}
            height={Math.max(10, box.height - 2)}
            rx={15}
            fill="none"
            stroke="var(--cs-line, rgba(23, 23, 23, 0.14))"
            strokeWidth={2}
          />
          <path
            d={progressPath}
            fill="none"
            stroke="var(--cs-accent, #ff5a2b)"
            strokeWidth={2.2}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${showRing ? (pct >= 100 ? 102 : pct) : 0} 200`}
            className="gz-file-ring-arc"
          />
        </svg>

        {/* Top floating progress percentage pill */}
        <div aria-hidden="true" className={`gz-file-pct-pill ${showRing ? 'is-visible' : ''}`}>
          {pct}%
        </div>

        {/* Image preview mode when avatar or scheme banner exists */}
        {showImagePreview ? (
          <div className="gz-dropzone-preview" style={{ padding: 14 }} onClick={e => e.stopPropagation()}>
            <img src={shownPreview} alt={file?.name || 'Uploaded image preview'} className="gz-dropzone-thumb" />
            <div className="gz-dropzone-info">
              <strong>{file?.name || 'Active image'}</strong>
              <small>{file ? formatBytes(file.size) : 'Click Replace or drop a new image over this box'}</small>
              <div className="gz-dropzone-actions">
                <button type="button" className="cs-button cs-small" onClick={openPicker} disabled={disabled || isUploading}>
                  <Upload size={14} /> Replace image
                </button>
                {(file || previewUrl) && onClear && (
                  <button
                    type="button"
                    className="cs-button cs-small"
                    onClick={() => {
                      setLocalError('')
                      onClear()
                    }}
                    disabled={disabled || isUploading}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Idle drag-and-drop prompt layer */}
            <div className={`gz-file-layer ${staggerClass(idleReveal)} ${isUploading || file ? 'is-inactive' : ''}`}>
              <span className="t-stagger-line t-stagger-line--1 gz-file-badge" aria-hidden="true">
                <CloudUpload size={20} />
              </span>
              <p className={`t-stagger-line t-stagger-line--2 gz-file-primary-text ${localError ? 'is-error' : ''}`}>
                {localError || (
                  <>
                    Drag and drop to upload or <span className="gz-file-select-accent">select</span>
                  </>
                )}
              </p>
              <p className="t-stagger-line t-stagger-line--3 gz-file-secondary-text">
                {hint ? `${allowedLabel} (max ${formatBytes(maxBytes)}) | ${hint}` : `${allowedLabel} (max ${formatBytes(maxBytes)})`}
              </p>
            </div>

            {/* Selected or actively uploading file layer */}
            <div
              className={`gz-file-layer ${staggerClass(uploadReveal)} ${!isUploading && !file ? 'is-inactive' : ''}`}
              onClick={e => {
                if (file && !isUploading) e.stopPropagation()
              }}
            >
              <span className="t-stagger-line t-stagger-line--1 gz-file-badge is-card">
                {activeFile ? <DefaultFileIcon file={activeFile} mode={mode} /> : <FileText size={20} aria-hidden="true" />}
              </span>
              <p className="t-stagger-line t-stagger-line--2 gz-file-primary-text">
                {activeFile?.name || 'Document'}
              </p>

              {isUploading ? (
                <div className="t-stagger-line t-stagger-line--3 gz-file-status-stack" role="status" aria-live="polite">
                  <p className={`gz-file-status-line ${pct < 100 ? 'is-visible' : 'is-hidden'}`}>
                    {progress?.stageLabel || `Uploading ${activeFile?.size ? formatBytes(activeFile.size) : ''}...`}
                    {progress?.speedBps > 0 ? ` (${formatSpeed(progress.speedBps)})` : ''}
                  </p>
                  <p className={`gz-file-status-line ${pct >= 100 ? 'is-visible' : 'is-hidden'}`}>
                    Upload complete, running verification checks...
                  </p>
                </div>
              ) : (
                <div className="t-stagger-line t-stagger-line--3" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <span className="gz-file-secondary-text">
                    {activeFile?.size ? `${formatBytes(activeFile.size)} | Ready to submit` : 'Ready to submit'}
                  </span>
                  <button type="button" className="cs-button cs-small" onClick={openPicker} disabled={disabled}>
                    Change
                  </button>
                  {onClear && (
                    <button
                      type="button"
                      className="cs-icon-button"
                      aria-label="Clear selected file"
                      onClick={() => {
                        setLocalError('')
                        onClear()
                      }}
                      disabled={disabled}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              )}

              {isUploading && onCancelUpload && pct < 100 && (
                <button
                  type="button"
                  className="cs-button cs-small"
                  style={{ marginTop: 4 }}
                  onClick={e => {
                    e.stopPropagation()
                    onCancelUpload()
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {!isUploading && completedMeta && (
        <div className="gz-upload-done" role="status">
          <CheckCircle2 size={15} />
          <span>
            {completedMeta.fileName || 'File'} uploaded successfully
            {completedMeta.durationMs ? ` in ${formatDuration(completedMeta.durationMs / 1000)}` : ''}
          </span>
        </div>
      )}
    </div>
  )
}
