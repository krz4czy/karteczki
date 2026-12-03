import { normalizeCode, normalizeName } from './room.ts'

export type Mode = 'tablet' | 'phone'

export type Entry = {
  code: string
  pin: string
  name: string
  serverUrl: string | null
  mode: Mode
}

const NAME_KEY = 'karteczki.name'
const CODE_KEY = 'karteczki.code'
const PIN_KEY = 'karteczki.pin'
const SERVER_KEY = 'karteczki.serverUrl'

export function detectMode(explicit?: string | null): Mode {
  if (explicit === 'tablet') return 'tablet'
  if (explicit === 'telefon') return 'phone'
  const width = window.innerWidth
  const height = window.innerHeight
  return width >= 1000 && width > height ? 'tablet' : 'phone'
}

export function readEntry(): Entry | null {
  const params = new URLSearchParams(window.location.search)
  const code = normalizeCode(params.get('pokoj') ?? '')
  if (!code) return null
  const storedName = localStorage.getItem(NAME_KEY) ?? ''
  return {
    code,
    pin: params.get('pin') ?? '',
    name: normalizeName(params.get('imie') ?? storedName),
    serverUrl: cleanServer(params.get('serwer') ?? ''),
    mode: detectMode(params.get('tryb')),
  }
}

export function remember(entry: Pick<Entry, 'code' | 'pin' | 'name' | 'serverUrl'>) {
  localStorage.setItem(NAME_KEY, entry.name)
  localStorage.setItem(CODE_KEY, entry.code)
  localStorage.setItem(PIN_KEY, entry.pin)
  if (entry.serverUrl) localStorage.setItem(SERVER_KEY, entry.serverUrl)
  else localStorage.removeItem(SERVER_KEY)
}

export function remembered() {
  return {
    code: localStorage.getItem(CODE_KEY) || 'dom',
    pin: localStorage.getItem(PIN_KEY) ?? '2580',
    name: localStorage.getItem(NAME_KEY) ?? '',
    serverUrl: localStorage.getItem(SERVER_KEY) ?? '',
  }
}

export function writeEntry(entry: Entry, replace = true) {
  const url = new URL(window.location.href)
  url.hash = ''
  url.search = ''
  url.searchParams.set('pokoj', entry.code)
  if (entry.pin) url.searchParams.set('pin', entry.pin)
  url.searchParams.set('tryb', entry.mode)
  if (entry.name && entry.name !== 'Domownik') url.searchParams.set('imie', entry.name)
  if (entry.serverUrl) url.searchParams.set('serwer', entry.serverUrl)
  const next = `${url.pathname}${url.search}`
  if (replace) history.replaceState(null, '', next)
  else history.pushState(null, '', next)
  return url.toString()
}

export function clearEntry() {
  const url = new URL(window.location.href)
  url.searchParams.delete('pokoj')
  url.searchParams.delete('pin')
  url.searchParams.delete('tryb')
  url.searchParams.delete('imie')
  url.searchParams.delete('serwer')
  history.replaceState(null, '', `${url.pathname}${url.search}`)
}

export function cleanServer(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!/^wss?:\/\//i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return null
  return trimmed.replace(/\/+$/, '')
}
