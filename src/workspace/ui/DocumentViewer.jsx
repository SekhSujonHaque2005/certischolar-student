import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine, ChevronLeft, ChevronRight, FileText, Image as ImageIcon,
  RotateCw, ZoomIn, ZoomOut,
} from 'lucide-react'
import * as pdfjsLib from 'pdfjs-dist'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

export function parseContentDispositionFilename(header) {
  if (!header) return ''
  const utfMatch = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)
  if (utfMatch) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^["']|["']$/g, ''))
    } catch {
      // fall through to standard match
    }
  }
  const plainMatch = /filename\s*=\s*"?([^";]+)"?/i.exec(header)
  return plainMatch ? plainMatch[1].trim() : ''
}

export async function detectDocumentInfo(blob, { fallbackName = '', fallbackMime = '', headers = null } = {}) {
  const headerName = parseContentDispositionFilename(headers?.get?.('Content-Disposition'))
  const headerMime = headers?.get?.('X-Document-Mime') || ''
  const rawBlobMime = blob?.type ? blob.type.split(';')[0].trim() : ''

  let sniffed = ''
  if (blob instanceof Blob) {
    try {
      const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
      if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
        sniffed = 'application/pdf'
      } else if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        sniffed = 'image/png'
      } else if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        sniffed = 'image/jpeg'
      } else if (
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
        && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
      ) {
        sniffed = 'image/webp'
      }
    } catch {
      // ignore slice failures
    }
  }

  const candidateName = headerName || fallbackName
  let resolvedMime = sniffed || headerMime || fallbackMime || (rawBlobMime && rawBlobMime !== 'application/octet-stream' ? rawBlobMime : '')
  if (!resolvedMime && candidateName) {
    const lower = candidateName.toLowerCase()
    if (lower.endsWith('.pdf')) resolvedMime = 'application/pdf'
    else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) resolvedMime = 'image/jpeg'
    else if (lower.endsWith('.png')) resolvedMime = 'image/png'
    else if (lower.endsWith('.webp')) resolvedMime = 'image/webp'
  }
  const ext = ({
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'text/csv': 'csv',
  })[resolvedMime] || 'bin'

  return {
    fileName: candidateName || `document.${ext}`,
    mimeType: resolvedMime || rawBlobMime || 'application/octet-stream',
  }
}

function PdfCanvasView({ blob, blobUrl, fileName, zoom, rotation, boxes = [], activeBoxIdx = -1, onPagesLoaded }) {
  const canvasRef = useRef(null)
  const [pageNum, setPageNum] = useState(1)
  const [numPages, setNumPages] = useState(0)
  const [pdfDoc, setPdfDoc] = useState(null)
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let loadedDoc = null
    setError('')
    setPageNum(1)
    setNumPages(0)
    setPdfDoc(null)

    async function loadPdf() {
      try {
        const buffer = blob ? await blob.arrayBuffer() : await fetch(blobUrl).then(r => r.arrayBuffer())
        if (cancelled) return
        const task = pdfjsLib.getDocument({ data: new Uint8Array(buffer) })
        loadedDoc = await task.promise
        if (cancelled) {
          loadedDoc.destroy()
          return
        }
        setPdfDoc(loadedDoc)
        setNumPages(loadedDoc.numPages)
        onPagesLoaded?.(loadedDoc.numPages)
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Unable to render PDF document.')
      }
    }
    if (blob || blobUrl) loadPdf()
    return () => {
      cancelled = true
      loadedDoc?.destroy?.()
    }
  }, [blob, blobUrl])

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return
    let renderTask = null
    let cancelled = false

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNum)
        if (cancelled || !canvasRef.current) return
        const baseViewport = page.getViewport({ scale: 1, rotation })
        const fitScale = Math.min(1.6, Math.max(0.65, 560 / Math.max(baseViewport.width, 1))) * zoom
        const viewport = page.getViewport({ scale: fitScale, rotation })
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const canvas = canvasRef.current
        canvas.width = Math.floor(viewport.width * dpr)
        canvas.height = Math.floor(viewport.height * dpr)
        canvas.style.width = `${Math.floor(viewport.width)}px`
        canvas.style.height = `${Math.floor(viewport.height)}px`
        setCanvasSize({ width: Math.floor(viewport.width), height: Math.floor(viewport.height) })

        const ctx = canvas.getContext('2d')
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        renderTask = page.render({ canvasContext: ctx, viewport })
        await renderTask.promise
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          setError('Unable to render PDF page.')
        }
      }
    }
    renderPage()
    return () => {
      cancelled = true
      renderTask?.cancel?.()
    }
  }, [pdfDoc, pageNum, zoom, rotation])

  if (error) {
    return (
      <div style={{ padding: 24, color: '#cbd5e1', textAlign: 'center', fontSize: 13 }}>
        <p style={{ margin: '0 0 10px' }}>{error}</p>
        {blobUrl && (
          <a className="cs-button cs-small cs-primary" href={blobUrl} download={fileName}>
            <ArrowDownToLine size={14} /> Download {fileName}
          </a>
        )}
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 10, justifyItems: 'center', padding: 14, width: '100%' }}>
      {numPages > 1 && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 10px', borderRadius: 999, background: 'rgba(15, 23, 42, 0.8)', color: '#e2e8f0', fontSize: 12 }}>
          <button
            type="button"
            className="cs-icon-button"
            style={{ width: 26, height: 26, color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            aria-label="Previous page"
            disabled={pageNum <= 1}
            onClick={() => setPageNum(p => Math.max(1, p - 1))}
          >
            <ChevronLeft size={14} />
          </button>
          <span>Page {pageNum} of {numPages}</span>
          <button
            type="button"
            className="cs-icon-button"
            style={{ width: 26, height: 26, color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            aria-label="Next page"
            disabled={pageNum >= numPages}
            onClick={() => setPageNum(p => Math.min(numPages, p + 1))}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}
      <div style={{ position: 'relative', boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)', borderRadius: 6, overflow: 'hidden', background: '#fff' }}>
        <canvas ref={canvasRef} style={{ display: 'block' }} />
        {pageNum === 1 && boxes.length > 0 && canvasSize.width > 0 && (
          <svg
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
          >
            {boxes.map((f, i) => f.boundingBox ? (
              <rect
                key={f.id || i}
                x={f.boundingBox[0]}
                y={f.boundingBox[1]}
                width={Math.max(0.02, f.boundingBox[2] - f.boundingBox[0])}
                height={Math.max(0.02, f.boundingBox[3] - f.boundingBox[1])}
                fill={i === activeBoxIdx ? 'rgba(15, 118, 110, 0.25)' : 'rgba(245, 158, 11, 0.16)'}
                stroke={i === activeBoxIdx ? '#14b8a6' : '#f59e0b'}
                strokeWidth="0.008"
              />
            ) : null)}
          </svg>
        )}
      </div>
    </div>
  )
}

export default function DocumentViewer({
  blob = null,
  blobUrl = '',
  fileName = 'document',
  mimeType = '',
  boxes = [],
  activeBoxIdx = -1,
  minHeight = 360,
}) {
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [resolved, setResolved] = useState({ fileName, mimeType })

  useEffect(() => {
    let active = true
    detectDocumentInfo(blob, { fallbackName: fileName, fallbackMime: mimeType })
      .then(info => {
        if (active) setResolved(info)
      })
    setZoom(1)
    setRotation(0)
    return () => { active = false }
  }, [blob, fileName, mimeType])

  const effectiveMime = resolved.mimeType || mimeType
  const effectiveName = resolved.fileName || fileName
  const isPdf = effectiveMime === 'application/pdf' || effectiveName.toLowerCase().endsWith('.pdf')
  const isImage = ['image/jpeg', 'image/png', 'image/webp'].includes(effectiveMime)
    || /\.(png|jpe?g|webp)$/i.test(effectiveName)
  const formatLabel = isPdf ? 'PDF' : effectiveMime.replace('image/', '').toUpperCase() || 'FILE'

  function handleDownload() {
    const href = blobUrl || (blob ? URL.createObjectURL(blob) : '')
    if (!href) return
    const link = document.createElement('a')
    link.href = href
    link.download = effectiveName
    link.click()
    if (!blobUrl) setTimeout(() => URL.revokeObjectURL(href), 1000)
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          padding: '8px 12px',
          borderRadius: 12,
          background: 'var(--cs-bg)',
          border: '1px solid var(--cs-line)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {isPdf ? <FileText size={16} /> : <ImageIcon size={16} />}
          <strong style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }} title={effectiveName}>
            {effectiveName}
          </strong>
          <span className="cs-pill">{formatLabel}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button type="button" className="cs-icon-button" aria-label="Zoom out" onClick={() => setZoom(z => Math.max(0.75, +(z - 0.15).toFixed(2)))}>
            <ZoomOut size={15} />
          </button>
          <span style={{ fontSize: 11.5, color: 'var(--cs-muted)', minWidth: 38, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button type="button" className="cs-icon-button" aria-label="Zoom in" onClick={() => setZoom(z => Math.min(2.2, +(z + 0.15).toFixed(2)))}>
            <ZoomIn size={15} />
          </button>
          <button type="button" className="cs-icon-button" aria-label="Rotate 90 degrees" onClick={() => setRotation(r => (r + 90) % 360)}>
            <RotateCw size={15} />
          </button>
          {(blobUrl || blob) && (
            <button type="button" className="cs-button cs-small" onClick={handleDownload}>
              <ArrowDownToLine size={14} /> Download
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          position: 'relative',
          minHeight,
          maxHeight: 520,
          borderRadius: 14,
          border: '1px solid var(--cs-line)',
          background: '#0f172a',
          overflow: 'auto',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {(blob || blobUrl) ? (
          isPdf ? (
            <PdfCanvasView
              blob={blob}
              blobUrl={blobUrl}
              fileName={effectiveName}
              zoom={zoom}
              rotation={rotation}
              boxes={boxes}
              activeBoxIdx={activeBoxIdx}
            />
          ) : isImage ? (
            <div style={{ padding: 14, position: 'relative', transform: `scale(${zoom}) rotate(${rotation}deg)`, transition: 'transform 0.2s ease' }}>
              <img src={blobUrl} alt={effectiveName} style={{ maxWidth: '100%', maxHeight: 420, display: 'block', borderRadius: 4 }} />
              {boxes.length > 0 && (
                <svg viewBox="0 0 1 1" preserveAspectRatio="none" style={{ position: 'absolute', inset: 14, width: 'calc(100% - 28px)', height: 'calc(100% - 28px)', pointerEvents: 'none' }}>
                  {boxes.map((f, i) => f.boundingBox ? (
                    <rect
                      key={f.id || i}
                      x={f.boundingBox[0]}
                      y={f.boundingBox[1]}
                      width={Math.max(0.02, f.boundingBox[2] - f.boundingBox[0])}
                      height={Math.max(0.02, f.boundingBox[3] - f.boundingBox[1])}
                      fill={i === activeBoxIdx ? 'rgba(15, 118, 110, 0.25)' : 'rgba(245, 158, 11, 0.16)'}
                      stroke={i === activeBoxIdx ? '#14b8a6' : '#f59e0b'}
                      strokeWidth="0.008"
                    />
                  ) : null)}
                </svg>
              )}
            </div>
          ) : (
            <div style={{ padding: 24, color: '#cbd5e1', textAlign: 'center', fontSize: 13 }}>
              <p style={{ margin: '0 0 12px' }}>Preview unavailable for {effectiveMime}.</p>
              <button type="button" className="cs-button cs-small cs-primary" onClick={handleDownload}>
                <ArrowDownToLine size={14} /> Download {effectiveName}
              </button>
            </div>
          )
        ) : (
          <div style={{ padding: 24, color: '#cbd5e1', textAlign: 'center', fontSize: 13 }}>
            No document preview loaded.
          </div>
        )}
      </div>
    </div>
  )
}
