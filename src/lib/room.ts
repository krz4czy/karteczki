const CODE_WORDS = [
  'kuchnia',
  'salon',
  'ogrod',
  'herbata',
  'slonce',
  'poranek',
  'kanapa',
  'balkon',
  'kartka',
  'miod',
  'weranda',
  'spizarnia',
]

export function normalizeCode(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
}

export function normalizeName(raw: string) {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, 24)
  return name || 'Domownik'
}

export function randomCode() {
  const word = CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)] ?? 'dom'
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${word}-${suffix}`
}

export async function roomChannel(code: string, pin: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`karteczki-room-v1|${code}|${pin}`),
  )
  return hex(new Uint8Array(digest)).slice(0, 32)
}

export async function roomKey(code: string, pin: string) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`karteczki|${code}|${pin}`),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new TextEncoder().encode('karteczki-tablica-v1'),
      iterations: 20_000,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function copyBytes(data: Uint8Array) {
  const copy = new Uint8Array(data.byteLength)
  copy.set(data)
  return copy
}

export async function encryptBytes(key: CryptoKey, data: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, copyBytes(data)),
  )
  const out = new Uint8Array(iv.length + cipher.length)
  out.set(iv, 0)
  out.set(cipher, iv.length)
  return out
}

export async function decryptBytes(key: CryptoKey, payload: Uint8Array) {
  if (payload.byteLength < 12 + 16) return null
  const iv = copyBytes(payload.subarray(0, 12))
  const data = copyBytes(payload.subarray(12))
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data),
    )
  } catch {
    return null
  }
}

function hex(bytes: Uint8Array) {
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

export type SyncMode = 'server' | 'relay'

export function resolveSyncUrl(custom: string | null) {
  const typed = custom?.trim() ?? ''
  if (typed) return typed
  const env = import.meta.env
  const baked = env?.VITE_SYNC_URL?.trim()
  if (baked) return baked
  if (env?.DEV) {
    const port = env.VITE_SYNC_PORT?.trim() || '47322'
    const host = typeof location === 'undefined' ? '127.0.0.1' : location.hostname
    return `ws://${host}:${port}`
  }
  return null
}
