import { useState } from 'react'
import type { FormEvent } from 'react'
import { cleanServer, detectMode, remembered, type Entry, type Mode } from '../lib/entry.ts'
import { normalizeCode, normalizeName, randomCode } from '../lib/room.ts'
import { Button } from './ui/button.tsx'
import { Input } from './ui/input.tsx'
import { Label } from './ui/label.tsx'

type JoinScreenProps = {
  onJoin: (entry: Entry) => void
}

export function JoinScreen({ onJoin }: JoinScreenProps) {
  const saved = remembered()
  const [code, setCode] = useState(saved.code)
  const [pin, setPin] = useState(saved.pin)
  const [name, setName] = useState(saved.name)
  const [server, setServer] = useState(saved.serverUrl)
  const [error, setError] = useState('')

  const submit = (mode: Mode | 'auto') => {
    const nextCode = normalizeCode(code)
    if (!nextCode) {
      setError('Wpisz kod pokoju, na przykład dom albo kuchnia.')
      return
    }
    const custom = cleanServer(server)
    if (server.trim() && !custom) {
      setError('Adres serwera zacznij od ws:// albo wss://.')
      return
    }
    onJoin({
      code: nextCode,
      pin,
      name: normalizeName(name),
      serverUrl: custom,
      mode: mode === 'auto' ? detectMode(null) : mode,
    })
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit('auto')
  }

  return (
    <main className="join">
      <div className="join-copy">
        <p className="eyebrow">Tablica domu</p>
        <h1 className="wordmark join-title">Karteczki</h1>
        <p className="lede">
          Jedna tablica na tablet w salonie i na telefony w kieszeni. Piszesz literę — reszta domu widzi ją od razu.
        </p>
      </div>
      <form className="hero-note" onSubmit={onSubmit}>
        <span className="tape" aria-hidden="true" />
        <div className="field">
          <Label htmlFor="kod">Kod pokoju</Label>
          <Input
            id="kod"
            value={code}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setCode(event.target.value)}
          />
        </div>
        <div className="field">
          <Label htmlFor="pin">PIN albo hasło</Label>
          <Input
            id="pin"
            value={pin}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setPin(event.target.value)}
          />
        </div>
        <div className="field">
          <Label htmlFor="imie">Twoje imię</Label>
          <Input id="imie" value={name} placeholder="np. Ola" maxLength={24} onChange={(event) => setName(event.target.value)} />
        </div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="join-actions">
          <Button type="submit" size="lg" data-testid="join-phone">
            Wejdź na tablicę
          </Button>
          <Button type="button" size="lg" variant="secondary" data-testid="join-tablet" onClick={() => submit('tablet')}>
            Wejdź jako tablet
          </Button>
        </div>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setCode(randomCode())
            setPin(String(1000 + Math.floor(Math.random() * 9000)))
          }}
        >
          Wygeneruj nowy kod i PIN
        </button>
        <details className="server-details">
          <summary>Mam własny serwer synchronizacji</summary>
          <Label htmlFor="serwer">Adres WebSocket</Label>
          <Input
            id="serwer"
            value={server}
            placeholder="wss://karteczki-sync.twoje-konto.workers.dev"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setServer(event.target.value)}
          />
        </details>
      </form>
      <p className="fine-print">
        Domyślny pokój do sprawdzenia: <strong>dom</strong>, PIN <strong>2580</strong>. Na tablecie zostaw tryb tabletu i
        dodaj stronę do ekranu początkowego. Inny PIN otwiera inną, pustą tablicę. Link, który skopiujesz w środku, zawiera
        PIN.
      </p>
    </main>
  )
}
