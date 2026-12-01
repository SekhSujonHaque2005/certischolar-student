import { useEffect, useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { listApplicationMessages, postApplicationMessage } from './accountApi.js'
import AiDraftButton from './AiDraftButton.jsx'
import { DoubleBezelCard } from './RadixUI.jsx'

export default function ApplicationChat({ applicationId, token, role = 'student' }) {
  const [messages, setMessages] = useState([])
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!token || !applicationId) return
    listApplicationMessages(token, applicationId)
      .then(data => setMessages(data?.results || []))
      .catch(() => {})
  }, [token, applicationId])

  async function handleSend(e) {
    e.preventDefault()
    if (!token || !body.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const msg = await postApplicationMessage(token, applicationId, body.trim())
      setMessages(prev => [...prev, msg])
      setBody('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <DoubleBezelCard
      title="Clarification & Verification Messages"
      subtitle="Audit-logged communication between applicant, reviewer, and committee"
      action={<MessageSquare size={18} aria-hidden="true" />}
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
          {messages.length ? messages.map(m => (
            <div
              key={m.id}
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: m.senderRole === role ? 'var(--cs-tint)' : 'var(--cs-bg)',
                border: '1px solid var(--cs-line)',
                display: 'grid',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <strong>{m.senderName} ({m.senderRole})</strong>
                <span style={{ color: 'var(--cs-muted)' }}>
                  {new Date(m.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13.5 }}>{m.body}</p>
            </div>
          )) : (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--cs-muted)' }}>No clarification messages posted on this application yet.</p>
          )}
        </div>
        <form onSubmit={handleSend} style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700 }}>New note or reply</span>
            <AiDraftButton
              token={token}
              task={role === 'reviewer' ? 'reupload_note' : 'clarification_reply'}
              label="Draft message"
              context={{ notes: body }}
              onDraft={text => setBody(text)}
            />
          </div>
          <textarea
            rows={2}
            value={body}
            placeholder="Write a clear message regarding verification or supporting records..."
            onChange={e => setBody(e.target.value)}
            style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid var(--cs-line)', font: 'inherit' }}
          />
          {error && <div className="cs-notice cs-error">{error}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="cs-button cs-primary cs-small" disabled={!token || !body.trim() || busy}>
              <Send size={14} /> {busy ? 'Sending...' : 'Send message'}
            </button>
          </div>
        </form>
      </div>
    </DoubleBezelCard>
  )
}
