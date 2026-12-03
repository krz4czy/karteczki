import { useEffect, useRef, useState } from 'react'
import type * as awarenessProtocol from 'y-protocols/awareness'
import * as Y from 'yjs'
import type { Entry, Mode } from '../lib/entry.ts'
import { writeEntry } from '../lib/entry.ts'
import { addNote, deleteNote, notesOf } from '../lib/notes.ts'
import { normalizeName } from '../lib/room.ts'
import type { LiveStatus } from '../lib/session.ts'
import { NoteCard } from './NoteCard.tsx'
import { PhoneSheet } from './PhoneSheet.tsx'
import { TopBar } from './TopBar.tsx'
import type { Tool } from './NoteToolbar.tsx'
import { Button } from './ui/button.tsx'

type Peer = { id: number; name: string; editing: string | null; activity: string; ts: number }

type BoardProps = {
  entry: Entry
  doc: Y.Doc
  awareness: awarenessProtocol.Awareness
  status: LiveStatus
  onMode: (mode: Mode) => void
  onName: (name: string) => void
  onLeave: () => void
}

export function Board({ entry, doc, awareness, status, onMode, onName, onLeave }: BoardProps) {
  const corkRef = useRef<HTMLDivElement>(null)
  const [ids, setIds] = useState<string[]>(() => [...notesOf(doc).keys()])
  const [selected, setSelected] = useState<string | null>(null)
  const [tool, setTool] = useState<Tool>('text')
  const [pen, setPen] = useState('#2a211c')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [peers, setPeers] = useState<Peer[]>([])
  const [chrome, setChrome] = useState(true)
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const notes = notesOf(doc)
    const sync = () => setIds([...notes.keys()])
    notes.observe(sync)
    sync()
    return () => notes.unobserve(sync)
  }, [doc])

  useEffect(() => {
    const read = () => {
      const now = Date.now()
      const list: Peer[] = []
      awareness.getStates().forEach((state, id) => {
        if (id === doc.clientID) return
        const user = state.user as Partial<Peer> | undefined
        if (!user?.name || !user.ts || now - user.ts > 20_000) return
        list.push({
          id,
          name: String(user.name),
          editing: user.editing ?? null,
          activity: user.activity === 'rysuje' ? 'rysuje' : 'pisze',
          ts: user.ts,
        })
      })
      setPeers(list)
    }
    awareness.on('change', read)
    const timer = setInterval(read, 4000)
    read()
    return () => {
      awareness.off('change', read)
      clearInterval(timer)
    }
  }, [awareness, doc])

  useEffect(() => {
    const publish = () => {
      awareness.setLocalState({
        user: {
          name: entry.name,
          ts: Date.now(),
          editing: editingId,
          activity: tool === 'text' ? 'pisze' : 'rysuje',
        },
      })
    }
    publish()
    const timer = setInterval(publish, 8000)
    return () => clearInterval(timer)
  }, [awareness, entry.name, editingId, tool])

  useEffect(() => {
    if (entry.mode !== 'tablet' || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const acquire = () => {
      if (stopped || document.visibilityState !== 'visible') return
      void navigator.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (stopped) void sentinel.release()
          else lock = sentinel
        })
        .catch(() => undefined)
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [entry.mode])

  useEffect(() => {
    const onOrientation = (event: DeviceOrientationEvent) => {
      const cork = corkRef.current
      if (!cork) return
      const x = Math.max(-1, Math.min(1, (event.gamma ?? 0) / 35))
      const y = Math.max(-1, Math.min(1, ((event.beta ?? 40) - 40) / 35))
      cork.style.setProperty('--px', x.toFixed(3))
      cork.style.setProperty('--py', y.toFixed(3))
    }
    window.addEventListener('deviceorientation', onOrientation)
    return () => window.removeEventListener('deviceorientation', onOrientation)
  }, [])

  const pokeChrome = () => {
    setChrome(true)
    if (idle.current) clearTimeout(idle.current)
    if (entry.mode === 'tablet' && !selected) {
      idle.current = setTimeout(() => setChrome(false), 7000)
    }
  }

  useEffect(() => {
    if (entry.mode !== 'tablet' || selected) return
    const timer = setTimeout(() => setChrome(false), 7000)
    return () => clearTimeout(timer)
  }, [entry.mode, selected])

  const notes = notesOf(doc)
  const selectedNote = selected ? notes.get(selected) : undefined

  const create = () => {
    const id = addNote(doc, entry.name)
    setSelected(id)
    setTool('text')
    pokeChrome()
  }

  const copy = async () => {
    const link = writeEntry(entry)
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      window.prompt('Skopiuj link do pokoju', link)
    }
  }

  return (
    <div className={`shell mode-${entry.mode}`} onPointerDown={pokeChrome}>
      <TopBar
        code={entry.code}
        mode={entry.mode}
        status={status}
        names={peers.map((peer) => peer.name)}
        selfName={entry.name}
        hidden={(entry.mode === 'tablet' && !chrome) || (entry.mode === 'phone' && selected !== null)}
        onToggleMode={() => onMode(entry.mode === 'tablet' ? 'phone' : 'tablet')}
        onAdd={create}
        onCopy={() => void copy()}
        onLeave={onLeave}
        onName={(value) => onName(normalizeName(value))}
      />
      {entry.mode === 'tablet' && !chrome ? (
        <button type="button" className="chrome-handle" onClick={pokeChrome}>
          Karteczki
        </button>
      ) : null}
      <div className="board-wrap">
        <div className="frame">
          <div
            className={`cork${entry.mode === 'phone' && selected ? ' sheet-open' : ''}`}
            ref={corkRef}
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) setSelected(null)
            }}
          >
            <svg className="filters" aria-hidden="true">
              <filter id="paper-grain">
                <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
              </filter>
            </svg>
            {ids.length === 0 ? (
              <div className="empty-card" data-testid="empty">
                <p className="empty-kicker">Pusto na tablicy</p>
                <p>Przypnij pierwszą karteczkę — zakupy, „wracam o 18”, albo rysunek dla domowników.</p>
                <Button onClick={create} data-testid="empty-add">
                  Dodaj karteczkę
                </Button>
              </div>
            ) : null}
            {ids.map((id) => {
              const note = notes.get(id)
              if (!note) return null
              const hint = peers
                .filter((peer) => peer.editing === id)
                .map((peer) => `${peer.name} ${peer.activity}`)
                .join(', ')
              return (
                <NoteCard
                  key={id}
                  doc={doc}
                  note={note}
                  variant="board"
                  mode={entry.mode}
                  selected={selected === id}
                  tool={tool}
                  pen={pen}
                  hint={hint || null}
                  corkRef={corkRef}
                  onSelect={() => {
                    setSelected(id)
                    if (selected !== id) setTool('text')
                  }}
                  onTool={setTool}
                  onPen={setPen}
                  onDelete={() => {
                    deleteNote(doc, id)
                    if (selected === id) setSelected(null)
                  }}
                  onEditing={(active) => setEditingId(active ? id : null)}
                />
              )
            })}
          </div>
        </div>
      </div>
      {status === 'offline' ? (
        <p className="offline-banner" role="status">
          Jesteś offline. Karteczki zostają na tym urządzeniu i dogonią resztę domu, gdy wróci sieć.
        </p>
      ) : null}
      {entry.mode === 'phone' && selectedNote ? (
        <PhoneSheet
          doc={doc}
          note={selectedNote}
          tool={tool}
          pen={pen}
          hint={
            peers
              .filter((peer) => peer.editing === selected)
              .map((peer) => `${peer.name} ${peer.activity}`)
              .join(', ') || null
          }
          corkRef={corkRef}
          onClose={() => setSelected(null)}
          onTool={setTool}
          onPen={setPen}
          onDelete={() => {
            if (!selected) return
            deleteNote(doc, selected)
            setSelected(null)
          }}
          onEditing={(active) => setEditingId(active && selected ? selected : null)}
        />
      ) : null}
    </div>
  )
}
