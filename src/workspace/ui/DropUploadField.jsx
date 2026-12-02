import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, CloudUpload, FileText, Image as ImageIcon, Trash2, Upload, X } from 'lucide-react'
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
  const [dragging, setDragging] = useState(false)
  const [localError, setLocalError] = useState('')
  const [objectUrl, setObjectUrl] = useState('')

  useEffect(() => {
    if (file && file.type?.startsWith('image/')) {
      const url = URL.createObjectURL(file)
      setObjectUrl(url)
      return () => URL.revokeObjectURL(url)
    }
    setObjectUrl('')
  }, [file])

  const shownPreview = objectUrl || previewUrl
  const isBusy = Boolean(progress && progress.percent < 100) || Boolean(progress && progress.active)

  function acceptCandidate(candidate) {
    if (!candidate || disabled || isBusy) return
    setLocalError('')
    if (!candidate.size || candidate.size > maxBytes) {
      setLocalError(`File must be between 1 byte and ${formatBytes(maxBytes)}.`)
      return
    }
    if (!matchesAccept(candidate, accept)) {
      setLocalError(
        mode === 'image'
          ? 'Unsupported image format. Please choose PNG, JPEG, or WebP.'
          : 'Unsupported file format. Please choose a valid PDF, PNG, JPEG, or WebP.',
      )
      return
    }
    onFileSelect?.(candidate)
  }

  function handleDrop(event) {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    if (disabled || isBusy) return
    const dropped = event.dataTransfer?.files?.[0]
    if (dropped) acceptCandidate(dropped)
  }

  function handleInputChange(event) {
    const picked = event.target.files?.[0]
    if (picked) acceptCandidate(picked)
    event.target.value = ''
  }

  function openPicker() {
    if (disabled || isBusy) return
    inputRef.current?.click()
  }

  const acceptSummary = mode === 'image'
    ? `Drag and drop an image here, or browse from device (up to ${formatBytes(maxBytes)})`
    : `Drag and drop a document here, or browse from device (up to ${formatBytes(maxBytes)})`

  return (
    <div className={`cs-input ${compact ? 'gz-drop-compact' : ''}`}>
      {label && (
        <label htmlFor={inputId}>
          {label}
          {required ? <span className="cs-required-star" aria-hidden="true">*</span> : null}
        </label>
      )}

      <div
        role="button"
        tabIndex={disabled || isBusy ? -1 : 0}
        aria-disabled={disabled || isBusy}
        className={`gz-dropzone ${dragging ? 'is-dragging' : ''} ${disabled ? 'is-disabled' : ''} ${shownPreview && mode === 'image' ? 'has-preview' : ''}`}
        onClick={openPicker}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            openPicker()
          }
        }}
        onDragEnter={e => {
          e.preventDefault()
          if (!disabled && !isBusy) setDragging(true)
        }}
        onDragOver={e => {
          e.preventDefault()
          if (!disabled && !isBusy && !dragging) setDragging(true)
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
          disabled={disabled || isBusy}
          className="gz-sr-only"
          onChange={handleInputChange}
        />

        {mode === 'image' && shownPreview ? (
          <div className="gz-dropzone-preview" onClick={e => e.stopPropagation()}>
            <img src={shownPreview} alt={file?.name || 'Uploaded banner preview'} className="gz-dropzone-thumb" />
            <div className="gz-dropzone-info">
              <strong>{file?.name || 'Active image banner'}</strong>
              <small>{file ? formatBytes(file.size) : 'Click Replace or drop a new image over this box'}</small>
              <div className="gz-dropzone-actions">
                <button type="button" className="cs-button" onClick={openPicker} disabled={disabled || isBusy}>
                  <Upload size={14} /> Replace image
                </button>
                {(file || previewUrl) && onClear && (
                  <button
                    type="button"
                    className="cs-button"
                    onClick={() => {
                      setLocalError('')
                      onClear()
                    }}
                    disabled={disabled || isBusy}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : file ? (
          <div className="gz-dropzone-file" onClick={e => e.stopPropagation()}>
            <span className="gz-dropzone-icon" aria-hidden="true">
              {mode === 'image' ? <ImageIcon size={20} /> : <FileText size={20} />}
            </span>
            <div className="gz-dropzone-info">
              <strong>{file.name}</strong>
              <small>{formatBytes(file.size)} · Ready to upload</small>
            </div>
            <div className="gz-dropzone-actions">
              <button type="button" className="cs-button" onClick={openPicker} disabled={disabled || isBusy}>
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
                  disabled={disabled || isBusy}
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="gz-dropzone-prompt">
            <span className="gz-dropzone-icon" aria-hidden="true">
              {mode === 'image' ? <ImageIcon size={20} /> : <CloudUpload size={20} />}
            </span>
            <div>
              <strong>{dragging ? 'Release to attach file' : acceptSummary}</strong>
              <small>{hint || 'Drop directly from your desktop or click to select from this device'}</small>
            </div>
          </div>
        )}
      </div>

      {progress && (
        <div className="gz-upload-meter" role="status" aria-live="polite">
          <div className="gz-upload-meter-head">
            <span>{progress.stageLabel || 'Uploading...'}</span>
            <strong>{progress.percent ?? 0}%</strong>
          </div>
          <div className="gz-progress-root" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent ?? 0}>
            <div
              className="gz-progress-indicator"
              style={{ transform: `translateX(-${100 - Math.min(100, Math.max(0, progress.percent ?? 0))}%)` }}
            />
          </div>
          <div className="gz-upload-meta">
            <span>
              {progress.total ? `${formatBytes(progress.loaded)} / ${formatBytes(progress.total)}` : ''}
              {progress.speedBps > 0 ? ` · ${formatSpeed(progress.speedBps)}` : ''}
            </span>
            <span>
              {progress.elapsedSec !== undefined ? `Elapsed: ${formatDuration(progress.elapsedSec)}` : ''}
              {progress.remainingSec !== null && progress.remainingSec !== undefined && progress.percent < 100
                ? ` · ${formatDuration(progress.remainingSec)} left`
                : ''}
            </span>
            {onCancelUpload && progress.percent < 100 && (
              <button type="button" className="cs-button" onClick={onCancelUpload}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {!progress && completedMeta && (
        <div className="gz-upload-done" role="status">
          <CheckCircle2 size={15} />
          <span>
            {completedMeta.fileName || 'File'} uploaded
            {completedMeta.durationMs ? ` in ${formatDuration(completedMeta.durationMs / 1000)}` : ''}
          </span>
        </div>
      )}

      {localError && (
        <div className="cs-notice cs-error" role="alert">
          {localError}
        </div>
      )}
    </div>
  )
}
