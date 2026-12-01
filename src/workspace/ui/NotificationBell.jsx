import { useCallback, useEffect, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Bell, CheckCheck } from 'lucide-react'
import { listInbox, markAllInboxRead } from './accountApi.js'

export default function NotificationBell({ token, epoch }) {
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!token) return
    try {
      const data = await listInbox(token, { limit: 8 })
      const results = data?.results || []
      setItems(results)
      setUnreadCount(results.filter(n => !n.readAt).length)
    } catch {
      /* Ignore transient background poll errors */
    }
  }, [token])

  useEffect(() => {
    refresh()
  }, [refresh, epoch])

  async function handleReadAll() {
    if (!token || busy) return
    setBusy(true)
    try {
      await markAllInboxRead(token)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="cs-icon-button" style={{ position: 'relative' }} aria-label="Notifications">
          <Bell size={18} />
          {unreadCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: 4,
                right: 4,
                minWidth: 16,
                height: 16,
                padding: '0 4px',
                borderRadius: 9999,
                background: 'var(--cs-accent)',
                color: '#ffffff',
                fontSize: 10,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {unreadCount}
            </span>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          style={{
            width: 320,
            maxWidth: '92vw',
            padding: 8,
            borderRadius: 16,
            background: 'var(--cs-paper, #ffffff)',
            border: '1px solid var(--cs-line, rgba(15,23,42,0.1))',
            boxShadow: '0 20px 44px -14px rgba(15,23,42,0.22)',
            zIndex: 70,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px 10px' }}>
            <strong style={{ fontSize: 13 }}>Inbox notifications</strong>
            <button
              type="button"
              className="cs-button cs-small"
              disabled={!unreadCount || busy}
              onClick={handleReadAll}
            >
              <CheckCheck size={13} /> Mark all read
            </button>
          </div>
          {items.length ? (
            <div style={{ display: 'grid', gap: 4, maxHeight: 280, overflowY: 'auto' }}>
              {items.map(n => (
                <DropdownMenu.Item key={n.id} asChild>
                  <a
                    href="#/inbox"
                    style={{
                      display: 'grid',
                      gap: 2,
                      padding: '8px 10px',
                      borderRadius: 10,
                      textDecoration: 'none',
                      background: n.readAt ? 'transparent' : 'var(--cs-tint)',
                      color: 'var(--cs-ink)',
                      fontSize: 12.5,
                    }}
                  >
                    <strong style={{ fontWeight: 700 }}>{n.title}</strong>
                    <span style={{ color: 'var(--cs-muted)', fontSize: 11.5 }}>
                      {new Date(n.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </a>
                </DropdownMenu.Item>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, padding: '12px 10px', fontSize: 12.5, color: 'var(--cs-muted)' }}>
              No recent notifications.
            </p>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
