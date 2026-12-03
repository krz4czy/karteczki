import { Component, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Board } from './components/Board.tsx'
import { JoinScreen } from './components/JoinScreen.tsx'
import { clearEntry, readEntry, remember, writeEntry, type Entry, type Mode } from './lib/entry.ts'
import { useRoomSession } from './lib/session.ts'

export default function App() {
  const [entry, setEntry] = useState<Entry | null>(() => readEntry())

  const join = (next: Entry) => {
    remember(next)
    writeEntry(next)
    setEntry(next)
  }

  const leave = () => {
    clearEntry()
    setEntry(null)
  }

  return (
    <ErrorBoundary>
      {entry ? (
        <Room
          entry={entry}
          onMode={(mode) => {
            const next = { ...entry, mode }
            writeEntry(next)
            setEntry(next)
          }}
          onName={(name) => {
            const next = { ...entry, name }
            remember(next)
            writeEntry(next)
            setEntry(next)
          }}
          onLeave={leave}
        />
      ) : (
        <JoinScreen onJoin={join} />
      )}
    </ErrorBoundary>
  )
}

function Room({
  entry,
  onMode,
  onName,
  onLeave,
}: {
  entry: Entry
  onMode: (mode: Mode) => void
  onName: (name: string) => void
  onLeave: () => void
}) {
  const session = useRoomSession(entry.code, entry.pin, entry.serverUrl)

  useEffect(() => {
    document.title = `Karteczki · ${entry.code}`
  }, [entry.code])

  if (!session.doc || !session.awareness) {
    return (
      <main className="boot" role="status">
        <p className="wordmark">Karteczki</p>
        <p>Rozkładam karteczki…</p>
      </main>
    )
  }

  return (
    <Board
      entry={entry}
      doc={session.doc}
      awareness={session.awareness}
      status={session.status}
      onMode={onMode}
      onName={onName}
      onLeave={onLeave}
    />
  )
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="boot">
          <p className="wordmark">Karteczki</p>
          <p>Coś się rozsypało. Odśwież tablicę — karteczki z tego urządzenia powinny wrócić.</p>
          <button type="button" className="text-button" onClick={() => window.location.reload()}>
            Odśwież
          </button>
        </main>
      )
    }
    return this.props.children
  }
}
