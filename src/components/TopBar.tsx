import { Link2, Plus, Smartphone, Tablet } from 'lucide-react'
import { useState } from 'react'
import type { Mode } from '../lib/entry.ts'
import type { LiveStatus } from '../lib/session.ts'
import { Button } from './ui/button.tsx'

const STATUS_LABEL: Record<LiveStatus, string> = {
  connecting: 'Łączenie…',
  live: 'Na żywo',
  offline: 'Offline',
}

type TopBarProps = {
  code: string
  mode: Mode
  status: LiveStatus
  names: string[]
  selfName: string
  hidden: boolean
  onToggleMode: () => void
  onAdd: () => void
  onCopy: () => void
  onLeave: () => void
  onName: (name: string) => void
}

export function TopBar({
  code,
  mode,
  status,
  names,
  selfName,
  hidden,
  onToggleMode,
  onAdd,
  onCopy,
  onLeave,
  onName,
}: TopBarProps) {
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)

  return (
    <header className={`topbar${hidden ? ' is-hidden' : ''}`}>
      <div className="topbar-card">
        <div className="brand">
          <p className="wordmark">Karteczki</p>
          <p className="room-code">pokój {code}</p>
        </div>
        <p className={`status status-${status}`} data-testid="status" role="status">
          <span className="status-dot" aria-hidden="true" />
          {STATUS_LABEL[status]}
          {names.length > 0 ? <span className="status-names">{names.join(', ')}</span> : null}
        </p>
        <div className="top-actions">
          {editing ? (
            <input
              className="name-input"
              aria-label="Twoje imię"
              defaultValue={selfName}
              autoFocus
              maxLength={24}
              onBlur={(event) => {
                onName(event.target.value)
                setEditing(false)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
          ) : (
            <button type="button" className="name-chip" onClick={() => setEditing(true)}>
              {selfName}
            </button>
          )}
          <Button size="sm" variant="secondary" onClick={onAdd} data-testid="add-note">
            <Plus aria-hidden="true" />
            Dodaj karteczkę
          </Button>
          <Button size="sm" variant="secondary" onClick={onToggleMode} data-testid="mode-toggle">
            {mode === 'tablet' ? <Smartphone aria-hidden="true" /> : <Tablet aria-hidden="true" />}
            {mode === 'tablet' ? 'Tryb telefonu' : 'Tryb tabletu'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              onCopy()
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1600)
            }}
          >
            <Link2 aria-hidden="true" />
            {copied ? 'Skopiowano' : 'Kopiuj link'}
          </Button>
          <Button size="sm" variant="ghost" className="text-[#fff8ee]" onClick={onLeave}>
            Zmień pokój
          </Button>
        </div>
      </div>
    </header>
  )
}
