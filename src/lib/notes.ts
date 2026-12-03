import * as Y from 'yjs'
import { PAPERS, type PaperId } from './palette.ts'
import { clamp } from './utils.ts'

export type Stroke = { color: string; size: number; points: number[] }

export type NoteView = {
  color: PaperId
  x: number
  y: number
  z: number
  rot: number
  w: number
  h: number
  author: string
  text: string
  strokes: Stroke[]
}

const LOCAL_TEXT = 'local-text'

export function notesOf(doc: Y.Doc) {
  return doc.getMap<Y.Map<unknown>>('notes')
}

function nextZ(doc: Y.Doc) {
  const meta = doc.getMap('meta')
  const next = Number(meta.get('z') ?? 0) + 1
  meta.set('z', next)
  return next
}

export function addNote(doc: Y.Doc, author: string) {
  const notes = notesOf(doc)
  const id = crypto.randomUUID()
  const note = new Y.Map<unknown>()
  const count = notes.size
  const paper = PAPERS[count % PAPERS.length] ?? PAPERS[0]
  doc.transact(() => {
    note.set('color', paper.id)
    note.set('x', 34 + ((count * 16) % 32))
    note.set('y', 46 + ((count * 12) % 20))
    note.set('rot', (count % 7) - 3)
    note.set('w', 22)
    note.set('h', 30)
    note.set('author', author)
    note.set('text', new Y.Text())
    note.set('strokes', new Y.Array<Y.Map<unknown>>())
    note.set('z', nextZ(doc))
    notes.set(id, note)
  })
  return id
}

export function deleteNote(doc: Y.Doc, id: string) {
  notesOf(doc).delete(id)
}

export function bringToFront(doc: Y.Doc, note: Y.Map<unknown>) {
  note.set('z', nextZ(doc))
}

export function readNote(note: Y.Map<unknown>): NoteView {
  const color = String(note.get('color') ?? 'slonce')
  return {
    color: (PAPERS.some((paper) => paper.id === color) ? color : 'slonce') as PaperId,
    x: Number(note.get('x') ?? 30),
    y: Number(note.get('y') ?? 30),
    z: Number(note.get('z') ?? 1),
    rot: Number(note.get('rot') ?? 0),
    w: Number(note.get('w') ?? 24),
    h: Number(note.get('h') ?? 34),
    author: String(note.get('author') ?? ''),
    text: textOf(note)?.toString() ?? '',
    strokes: readStrokes(note),
  }
}

export function textOf(note: Y.Map<unknown>) {
  const text = note.get('text')
  return text instanceof Y.Text ? text : null
}

export function applyTextDiff(ytext: Y.Text, next: string) {
  const prev = ytext.toString()
  if (prev === next) return
  let start = 0
  while (start < prev.length && start < next.length && prev[start] === next[start]) start += 1
  let end = 0
  while (
    end < prev.length - start &&
    end < next.length - start &&
    prev[prev.length - 1 - end] === next[next.length - 1 - end]
  ) {
    end += 1
  }
  const remove = prev.length - start - end
  const insert = next.slice(start, next.length - end)
  ytext.doc?.transact(() => {
    if (remove > 0) ytext.delete(start, remove)
    if (insert) ytext.insert(start, insert)
  }, LOCAL_TEXT)
}

export function isLocalText(origin: unknown) {
  return origin === LOCAL_TEXT
}

function strokesOf(note: Y.Map<unknown>) {
  const strokes = note.get('strokes')
  return strokes instanceof Y.Array ? strokes : null
}

export function readStrokes(note: Y.Map<unknown>): Stroke[] {
  const strokes = strokesOf(note)
  if (!strokes) return []
  const list: Stroke[] = []
  for (const item of strokes) {
    if (!(item instanceof Y.Map)) continue
    const points = item.get('points')
    list.push({
      color: String(item.get('color') ?? '#2a211c'),
      size: Number(item.get('size') ?? 3),
      points: points instanceof Y.Array ? (points.toArray() as number[]) : [],
    })
  }
  return list
}

export function beginStroke(note: Y.Map<unknown>, color: string) {
  let strokes = strokesOf(note)
  if (!strokes) {
    strokes = new Y.Array<Y.Map<unknown>>()
    note.set('strokes', strokes)
  }
  if (strokes.length > 80) strokes.delete(0, strokes.length - 80)
  const stroke = new Y.Map<unknown>()
  const points = new Y.Array<number>()
  stroke.set('color', color)
  stroke.set('size', 3)
  stroke.set('points', points)
  strokes.push([stroke])
  return points
}

export function undoStroke(note: Y.Map<unknown>) {
  const strokes = strokesOf(note)
  if (strokes && strokes.length > 0) strokes.delete(strokes.length - 1, 1)
}

export function eraseNear(note: Y.Map<unknown>, x: number, y: number) {
  const strokes = strokesOf(note)
  if (!strokes) return
  for (let index = strokes.length - 1; index >= 0; index -= 1) {
    const stroke = strokes.get(index)
    if (!(stroke instanceof Y.Map)) continue
    const points = stroke.get('points')
    if (!(points instanceof Y.Array)) continue
    const flat = points.toArray() as number[]
    for (let cursor = 0; cursor < flat.length; cursor += 2) {
      const dx = (flat[cursor] ?? 0) - x
      const dy = (flat[cursor + 1] ?? 0) - y
      if (dx * dx + dy * dy < 40 * 40) {
        strokes.delete(index, 1)
        return
      }
    }
  }
}

export function moveNote(note: Y.Map<unknown>, x: number, y: number) {
  note.set('x', Math.round(clamp(x, 14, 86) * 10) / 10)
  note.set('y', Math.round(clamp(y, 24, 82) * 10) / 10)
}

export function resizeNote(note: Y.Map<unknown>, w: number, h: number) {
  note.set('w', Math.round(clamp(w, 16, 48) * 10) / 10)
  note.set('h', Math.round(clamp(h, 18, 64) * 10) / 10)
}
