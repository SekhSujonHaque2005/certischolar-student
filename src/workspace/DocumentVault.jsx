import { useEffect, useState } from 'react'
import { FileCheck2, FolderLock } from 'lucide-react'
import { listDocumentVault } from './ui/accountApi.js'
import { DoubleBezelCard } from './ui/RadixUI.jsx'

export default function DocumentVault({ runtime }) {
  const token = runtime.token
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }
    listDocumentVault(token)
      .then(data => setDocs(data?.results || []))
      .finally(() => setLoading(false))
  }, [token, runtime.epoch])

  return (
    <div className="cs-section" style={{ display: 'grid', gap: 18 }}>
      <DoubleBezelCard
        title="Verified Document Vault"
        subtitle="Deduplicated certificates stored cleanly across applications with OCR verification status"
        action={<FolderLock size={19} aria-hidden="true" />}
      >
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
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="cs-pill">OCR {Math.round((doc.aggregateConfidence || 0) * 100)}%</span>
                  <span className={`cs-status ${doc.status === 'VERIFIED' ? 'cs-success' : 'cs-attention'}`}>{doc.status}</span>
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
    </div>
  )
}
