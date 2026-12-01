import { useEffect, useState } from 'react'
import { ArrowDownToLine, Eye, FileCheck2, FolderLock } from 'lucide-react'
import { call, saveFile } from './api.js'
import { listDocumentVault } from './ui/accountApi.js'
import DocumentViewer, { detectDocumentInfo } from './ui/DocumentViewer.jsx'
import { DoubleBezelCard, RadixDialog } from './ui/RadixUI.jsx'

export default function DocumentVault({ runtime }) {
  const token = runtime.token
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [viewerDoc, setViewerDoc] = useState(null)
  const [viewerError, setViewerError] = useState('')
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }
    listDocumentVault(token)
      .then(data => setDocs(data?.results || []))
      .finally(() => setLoading(false))
  }, [token, runtime.epoch])

  async function openDocument(doc, { downloadOnly = false } = {}) {
    if (!token || !doc?.id || busyId) return
    setBusyId(doc.id)
    setViewerError('')
    try {
      const res = await call('downloadDocument', { token, params: { document_id: doc.id } })
      if (!(res.data instanceof Blob)) throw new Error('File stream unavailable.')
      const info = await detectDocumentInfo(res.data, {
        fallbackName: doc.fileName,
        fallbackMime: doc.mimeType,
        headers: res.headers,
      })
      if (downloadOnly) {
        saveFile(res.data, info.fileName)
        return
      }
      if (viewerDoc?.url) URL.revokeObjectURL(viewerDoc.url)
      setViewerDoc({
        blob: res.data,
        url: URL.createObjectURL(res.data),
        fileName: info.fileName,
        mimeType: info.mimeType,
        docType: doc.docType,
      })
      setViewerOpen(true)
    } catch (err) {
      setViewerError(err.message || 'Unable to open document.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 18 }}>
      <DoubleBezelCard
        title="Verified Document Vault"
        subtitle="Deduplicated certificates stored cleanly across applications with OCR verification status"
        action={<FolderLock size={19} aria-hidden="true" />}
      >
        {viewerError && <div className="cs-notice cs-error" style={{ marginBottom: 10 }}>{viewerError}</div>}
        {loading ? (
          <p className="cs-muted">Loading vault records...</p>
        ) : docs.length ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {docs.map(doc => (
              <div
                key={doc.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--cs-bg)',
                  border: '1px solid var(--cs-line)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <FileCheck2 size={18} />
                  <div>
                    <strong style={{ display: 'block', fontSize: 14 }}>{doc.fileName}</strong>
                    <span style={{ fontSize: 12, color: 'var(--cs-muted)' }}>
                      {doc.docType} | {doc.schemeTitle} ({doc.applicationNumber})
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="cs-pill">OCR {Math.round((doc.aggregateConfidence || 0) * 100)}%</span>
                  <span className={`cs-status ${doc.status === 'VERIFIED' ? 'cs-success' : 'cs-attention'}`}>{doc.status}</span>
                  <button
                    type="button"
                    className="cs-button cs-small"
                    disabled={busyId === doc.id}
                    onClick={() => openDocument(doc)}
                  >
                    <Eye size={14} /> {busyId === doc.id ? 'Opening...' : 'View'}
                  </button>
                  <button
                    type="button"
                    className="cs-button cs-small"
                    disabled={busyId === doc.id}
                    onClick={() => openDocument(doc, { downloadOnly: true })}
                  >
                    <ArrowDownToLine size={14} /> Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, color: 'var(--cs-muted)' }}>
            No uploaded verification documents yet. Documents attached inside Apply Wizard or Applications appear here automatically.
          </p>
        )}
      </DoubleBezelCard>

      <RadixDialog
        open={viewerOpen}
        onOpenChange={open => {
          setViewerOpen(open)
          if (!open && viewerDoc?.url) {
            URL.revokeObjectURL(viewerDoc.url)
            setViewerDoc(null)
          }
        }}
        title={viewerDoc?.fileName || 'Document Viewer'}
        subtitle={viewerDoc?.docType || ''}
      >
        {viewerDoc && (
          <DocumentViewer
            blob={viewerDoc.blob}
            blobUrl={viewerDoc.url}
            fileName={viewerDoc.fileName}
            mimeType={viewerDoc.mimeType}
            minHeight={360}
          />
        )}
      </RadixDialog>
    </div>
  )
}
