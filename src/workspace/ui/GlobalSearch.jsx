import { useEffect, useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { RadixDialog } from './RadixUI.jsx'

export default function GlobalSearch({ pages = [], open, onOpenChange }) {
  const [query, setQuery] = useState('')

  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  const filtered = pages.filter(p => !query.trim() || `${p.title} ${p.lead || ''}`.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <RadixDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Quick navigation"
      subtitle="Search workspace views or press Ctrl+K anytime"
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 12, border: '1px solid var(--cs-line)', background: 'var(--cs-bg)' }}>
          <Search size={16} />
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Jump to overview, applications, profile, settings..."
            style={{ width: '100%', border: 0, background: 'transparent', outline: 'none', color: 'var(--cs-ink)', font: 'inherit' }}
          />
        </div>
        <div style={{ display: 'grid', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
          {filtered.map(item => (
            <a
              key={item.slug}
              href={`#/${item.slug}`}
              onClick={() => onOpenChange(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid var(--cs-line)',
                textDecoration: 'none',
                color: 'var(--cs-ink)',
                background: 'var(--cs-paper)',
              }}
            >
              <div>
                <strong style={{ display: 'block', fontSize: 13.5 }}>{item.title}</strong>
                {item.lead && <span style={{ fontSize: 12, color: 'var(--cs-muted)' }}>{item.lead}</span>}
              </div>
              <ArrowRight size={15} />
            </a>
          ))}
        </div>
      </div>
    </RadixDialog>
  )
}
