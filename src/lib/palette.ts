export const PAPERS = [
  { id: 'slonce', name: 'Słońce', face: '#ffe56a', edge: '#e0bc2e', ink: '#3a2a08', shade: '#ffd84a' },
  { id: 'roza', name: 'Róża', face: '#ffc8d8', edge: '#e59aaf', ink: '#4c2030', shade: '#ffb4c9' },
  { id: 'mieta', name: 'Mięta', face: '#c8f6d2', edge: '#8ed6a0', ink: '#143326', shade: '#b4ecc2' },
  { id: 'niebo', name: 'Niebo', face: '#c9e7ff', edge: '#8ec4ef', ink: '#173248', shade: '#b5dcff' },
  { id: 'brzoskwinia', name: 'Brzoskwinia', face: '#ffd4b0', edge: '#e7b48a', ink: '#3f2916', shade: '#ffc599' },
  { id: 'bez', name: 'Bez', face: '#e5d4ff', edge: '#c4b0ea', ink: '#2c2344', shade: '#dcc4ff' },
] as const

export type PaperId = (typeof PAPERS)[number]['id']

export function paperById(id: string) {
  return PAPERS.find((paper) => paper.id === id) ?? PAPERS[0]
}

export const PENS = [
  { id: 'atrament', name: 'Atrament', color: '#2a211c' },
  { id: 'czerwon', name: 'Czerwień', color: '#c4233a' },
  { id: 'granat', name: 'Granat', color: '#1d4e89' },
  { id: 'las', name: 'Las', color: '#1c6b45' },
] as const

export const PRESENCE = ['#c4492c', '#1d6b4f', '#1d4e89', '#a15c12', '#6b3a8a']

export function presenceColor(name: string) {
  let hash = 0
  for (const char of name) hash = (hash + char.charCodeAt(0)) % PRESENCE.length
  return PRESENCE[hash] ?? PRESENCE[0]
}
