import { useState } from 'react'
import { LoaderCircle, PenLine } from 'lucide-react'
import { aiAssist } from './accountApi.js'

export default function AiDraftButton({ token, task, context, label = 'Draft text', onDraft, onError }) {
  const [busy, setBusy] = useState(false)

  async function handleClick() {
    if (!token || busy) return
    setBusy(true)
    try {
      const result = await aiAssist(token, task, context)
      if (result?.text) onDraft?.(result.text, result)
    } catch (err) {
      onError?.(err.message || 'Unable to generate draft right now.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className="gz-ai-btn"
      disabled={!token || busy}
      onClick={handleClick}
    >
      {busy ? <LoaderCircle size={13} aria-hidden="true" /> : <PenLine size={13} aria-hidden="true" />}
      <span>{busy ? 'Drafting...' : label}</span>
    </button>
  )
}
