import { useState } from 'react'
import { LoaderCircle, PenLine } from 'lucide-react'
import { aiAssist } from './accountApi.js'

export function stripAiMarkdown(raw = '') {
  const lines = []
  for (const line of String(raw || '').split(/\r?\n/)) {
    const s = line.trim()
    if (!s) continue
    const plain = s.replace(/[*_`#]+/g, '').trim()
    if (/^(?:[A-Za-z0-9 &/'-]{1,40}(?:Profile|Bio|Summary|Overview|Program|Bio:|Program:|Title:))$/i.test(plain)) continue
    if (/^(?:Program|Profile|Subject|Title)\s*:\s*[^.]{0,80}$/i.test(plain)) continue
    let cleaned = s.replace(/^\s*#{1,6}\s+/, '')
    cleaned = cleaned.replace(/^\*{1,2}(?:Bio|Summary|Profile|Program|Overview|Draft)\s*:?\*{0,2}\s*/i, '')
    cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, '$1').replace(/__(.*?)__/g, '$1').replace(/`([^`]+)`/g, '$1')
    if (cleaned.trim()) lines.push(cleaned.trim())
  }
  return lines.join('\n\n').trim()
}

function renderInlineTokens(text, keyPrefix) {
  const tokens = []
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*)/g
  let lastIndex = 0
  let match
  let idx = 0
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index))
    }
    const raw = match[0]
    if ((raw.startsWith('**') && raw.endsWith('**')) || (raw.startsWith('__') && raw.endsWith('__'))) {
      tokens.push(<strong key={`${keyPrefix}-b-${idx}`}>{raw.slice(2, -2)}</strong>)
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(<code key={`${keyPrefix}-c-${idx}`}>{raw.slice(1, -1)}</code>)
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(<em key={`${keyPrefix}-i-${idx}`}>{raw.slice(1, -1)}</em>)
    } else {
      tokens.push(raw)
    }
    lastIndex = pattern.lastIndex
    idx += 1
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex))
  }
  return tokens
}

export function AiFormattedText({ text = '', style = {} }) {
  const lines = String(text || '').split(/\r?\n/)
  const blocks = []
  let listType = null
  let listItems = []

  const flushList = () => {
    if (!listItems.length) return
    const items = listItems.map((item, idx) => (
      <li key={idx} style={{ marginBottom: 4 }}>{renderInlineTokens(item, `li-${blocks.length}-${idx}`)}</li>
    ))
    blocks.push(
      listType === 'ol'
        ? <ol key={`ol-${blocks.length}`} style={{ margin: '0 0 8px', paddingLeft: 20 }}>{items}</ol>
        : <ul key={`ul-${blocks.length}`} style={{ margin: '0 0 8px', paddingLeft: 18 }}>{items}</ul>,
    )
    listType = null
    listItems = []
  }

  lines.forEach((rawLine, lineIdx) => {
    const line = rawLine.trim()
    if (!line) {
      flushList()
      return
    }
    const ulMatch = line.match(/^[-*]\s+(.+)$/)
    const olMatch = line.match(/^\d+\.\s+(.+)$/)
    const headingMatch = line.match(/^#{1,6}\s+(.+)$/)
    if (ulMatch) {
      if (listType && listType !== 'ul') flushList()
      listType = 'ul'
      listItems.push(ulMatch[1])
    } else if (olMatch) {
      if (listType && listType !== 'ol') flushList()
      listType = 'ol'
      listItems.push(olMatch[1])
    } else if (headingMatch) {
      flushList()
      blocks.push(
        <div key={`h-${lineIdx}`} style={{ fontWeight: 700, marginBottom: 6 }}>
          {renderInlineTokens(headingMatch[1], `hd-${lineIdx}`)}
        </div>,
      )
    } else {
      flushList()
      blocks.push(
        <p key={`p-${lineIdx}`} style={{ margin: '0 0 8px' }}>
          {renderInlineTokens(line, `p-${lineIdx}`)}
        </p>,
      )
    }
  })
  flushList()

  return (
    <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--cs-ink)', ...style }}>
      {blocks}
    </div>
  )
}

export default function AiDraftButton({
  token,
  task,
  context,
  label = 'Draft text',
  plainText = true,
  onDraft,
  onError,
  onBusyChange,
}) {
  const [busy, setBusy] = useState(false)

  async function handleClick() {
    if (!token || busy) return
    setBusy(true)
    onBusyChange?.(true)
    try {
      const result = await aiAssist(token, task, context)
      if (result?.text) {
        const output = plainText ? stripAiMarkdown(result.text) : result.text
        onDraft?.(output || result.text, result)
      }
    } catch (err) {
      onError?.(err.message || 'Unable to generate draft right now.')
    } finally {
      setBusy(false)
      onBusyChange?.(false)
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
