import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import * as Y from 'yjs'
import { paperById } from '../lib/palette.ts'
import {
  applyTextDiff,
  beginStroke,
  bringToFront,
  eraseNear,
  isLocalText,
  moveNote,
  readNote,
  resizeNote,
  textOf,
  undoStroke,
} from '../lib/notes.ts'
import { clamp } from '../lib/utils.ts'
import { NoteToolbar, type Tool } from './NoteToolbar.tsx'

type NoteCardProps = {
  doc: Y.Doc
  note: Y.Map<unknown>
  variant: 'board' | 'sheet'
  mode: 'tablet' | 'phone'
  selected: boolean
  tool: Tool
  pen: string
  hint: string | null
  corkRef: RefObject<HTMLElement | null>
  onSelect: () => void
  onTool: (tool: Tool) => void
  onPen: (color: string) => void
  onDelete: () => void
  onEditing: (active: boolean) => void
}

export function NoteCard({
  doc,
  note,
  variant,
  mode,
  selected,
  tool,
  pen,
  hint,
  corkRef,
  onSelect,
  onTool,
  onPen,
  onDelete,
  onEditing,
}: NoteCardProps) {
  const [version, setVersion] = useState(0)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 })
  const [armed, setArmed] = useState(false)
  const [armScope, setArmScope] = useState(selected)
  if (armScope !== selected) {
    setArmScope(selected)
    setArmed(false)
  }
  const textRef = useRef<HTMLTextAreaElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const drawing = useRef<Y.Array<number> | null>(null)
  const pending = useRef<number[]>([])
  const frame = useRef(0)
  const data = readNote(note)
  const paper = paperById(data.color)
  const ytext = textOf(note)
  const interactive = variant === 'sheet' || mode === 'tablet'
  const showDock = selected && (variant === 'sheet' || mode === 'tablet')

  useEffect(() => {
    const bump = () => setVersion((value) => value + 1)
    note.observeDeep(bump)
    return () => note.unobserveDeep(bump)
  }, [note])

  useEffect(() => {
    const element = textRef.current
    if (!element || !ytext) return
    let composing = false
    const write = () => {
      if (!composing) applyTextDiff(ytext, element.value)
    }
    const onStart = () => {
      composing = true
    }
    const onEnd = () => {
      composing = false
      write()
    }
    const onRemote = (event: Y.YTextEvent) => {
      const local = isLocalText(event.transaction.origin) && document.activeElement === element
      if (local) return
      const start = element.selectionStart ?? 0
      const end = element.selectionEnd ?? start
      let index = 0
      let shiftStart = 0
      let shiftEnd = 0
      for (const op of event.delta) {
        if (op.retain) index += op.retain
        else if (typeof op.insert === 'string') {
          if (index < start) shiftStart += op.insert.length
          if (index < end) shiftEnd += op.insert.length
          index += op.insert.length
        } else if (op.delete) {
          if (index < start) shiftStart -= Math.min(op.delete, start - index)
          if (index < end) shiftEnd -= Math.min(op.delete, end - index)
        }
      }
      const next = ytext.toString()
      const focused = document.activeElement === element
      if (element.value !== next) element.value = next
      if (focused) {
        const caret = clamp(start + shiftStart, 0, next.length)
        const tail = clamp(end + shiftEnd, 0, next.length)
        element.setSelectionRange(caret, tail)
      }
    }
    element.value = ytext.toString()
    element.addEventListener('input', write)
    element.addEventListener('compositionstart', onStart)
    element.addEventListener('compositionend', onEnd)
    ytext.observe(onRemote)
    return () => {
      element.removeEventListener('input', write)
      element.removeEventListener('compositionstart', onStart)
      element.removeEventListener('compositionend', onEnd)
      ytext.unobserve(onRemote)
    }
  }, [ytext])

  useEffect(() => {
    if (selected && tool === 'text' && variant === 'sheet') textRef.current?.focus()
  }, [selected, tool, variant])

  const pointFrom = (event: ReactPointerEvent) => {
    const svg = svgRef.current
    if (!svg) return null
    const point = svg.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    const matrix = svg.getScreenCTM()
    if (!matrix) return null
    const mapped = point.matrixTransform(matrix.inverse())
    return [clamp(mapped.x, 0, 1000), clamp(mapped.y, 0, 1000)] as const
  }

  const flush = () => {
    const target = drawing.current
    const batch = pending.current
    if (!target || batch.length === 0) return
    target.push(batch.splice(0, batch.length))
  }

  const onDrawDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive || tool === 'text') return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    onSelect()
    bringToFront(doc, note)
    const point = pointFrom(event)
    if (!point) return
    if (tool === 'erase') {
      eraseNear(note, point[0], point[1])
      return
    }
    drawing.current = beginStroke(note, pen)
    pending.current = [point[0], point[1]]
    flush()
  }

  const onDrawMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive || tool === 'text') return
    const point = pointFrom(event)
    if (!point) return
    if (tool === 'erase') {
      if (event.buttons !== 1 && event.pointerType !== 'touch') return
      eraseNear(note, point[0], point[1])
      return
    }
    if (!drawing.current) return
    pending.current.push(point[0], point[1])
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      flush()
    })
  }

  const onDrawUp = () => {
    flush()
    drawing.current = null
  }

  const onTapeDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (variant !== 'board') return
    event.preventDefault()
    event.stopPropagation()
    onSelect()
    bringToFront(doc, note)
    const origin = { x: event.clientX, y: event.clientY, nx: data.x, ny: data.y }
    let latest = { x: data.x, y: data.y }
    let sent = 0
    const move = (ev: PointerEvent) => {
      const cork = corkRef.current
      if (!cork) return
      const rect = cork.getBoundingClientRect()
      latest = {
        x: origin.nx + ((ev.clientX - origin.x) / rect.width) * 100,
        y: origin.ny + ((ev.clientY - origin.y) / rect.height) * 100,
      }
      setDrag(latest)
      const now = performance.now()
      if (now - sent > 48) {
        sent = now
        moveNote(note, latest.x, latest.y)
      }
    }
    const up = () => {
      moveNote(note, latest.x, latest.y)
      setDrag(null)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const onResizeDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const origin = { x: event.clientX, y: event.clientY, w: data.w, h: data.h }
    const move = (ev: PointerEvent) => {
      const cork = corkRef.current
      if (!cork) return
      const rect = cork.getBoundingClientRect()
      const dw = ((ev.clientX - origin.x) / rect.width) * 100
      const dh = ((ev.clientY - origin.y) / rect.height) * 100
      resizeNote(note, origin.w + dw * 2, origin.h + dh * 2)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const x = drag?.x ?? data.x
  const y = drag?.y ?? data.y
  void version

  return (
    <article
      className={`note${drag ? ' is-dragging' : ''}${selected ? ' is-selected' : ''}${variant === 'sheet' ? ' is-sheet' : ''}`}
      style={
        variant === 'sheet'
          ? undefined
          : { left: `${x}%`, top: `${y}%`, width: `${data.w}%`, height: `${data.h}%`, zIndex: data.z }
      }
      data-testid="note"
      onPointerEnter={(event) => {
        if (variant !== 'board' || drag) return
        const rect = event.currentTarget.getBoundingClientRect()
        const px = (event.clientX - rect.left) / rect.width - 0.5
        const py = (event.clientY - rect.top) / rect.height - 0.5
        setTilt({ rx: py * -8, ry: px * 10 })
      }}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
    >
      <div className="note-spin" style={{ ['--rot' as string]: `${variant === 'sheet' ? -0.4 : data.rot}deg` }}>
        <div className="note-tilt" style={{ ['--rx' as string]: `${tilt.rx}deg`, ['--ry' as string]: `${tilt.ry}deg` }}>
          <div
            className="note-paper"
            style={{
              ['--face' as string]: paper.face,
              ['--edge' as string]: paper.edge,
              ['--ink' as string]: paper.ink,
              ['--shade' as string]: paper.shade,
            }}
            onPointerDown={() => {
              onSelect()
              if (variant === 'board') bringToFront(doc, note)
            }}
          >
            {variant === 'board' ? (
              <button type="button" className="tape" aria-label="Przesuń karteczkę" onPointerDown={onTapeDown} />
            ) : (
              <span className="tape" aria-hidden="true" />
            )}
            {hint ? <span className="live-hint">{hint}</span> : null}
            <textarea
              ref={textRef}
              className="note-text"
              placeholder="Napisz coś…"
              aria-label="Treść karteczki"
              readOnly={!interactive || tool !== 'text'}
              style={{ pointerEvents: interactive && tool === 'text' ? 'auto' : 'none' }}
              data-testid={variant === 'sheet' ? 'sheet-text' : 'note-text'}
              onFocus={() => onEditing(true)}
              onBlur={() => onEditing(false)}
            />
            <svg
              ref={svgRef}
              className="ink"
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              data-testid={variant === 'sheet' ? 'draw-layer' : 'board-ink'}
              style={{ pointerEvents: interactive && tool !== 'text' ? 'auto' : 'none' }}
              onPointerDown={onDrawDown}
              onPointerMove={onDrawMove}
              onPointerUp={onDrawUp}
              onPointerCancel={onDrawUp}
            >
              {data.strokes.map((stroke, index) =>
                stroke.points.length <= 2 ? (
                  <circle
                    key={index}
                    data-testid="ink-stroke"
                    cx={stroke.points[0] ?? 0}
                    cy={stroke.points[1] ?? 0}
                    r={18}
                    fill={stroke.color}
                  />
                ) : (
                  <polyline
                    key={index}
                    data-testid="ink-stroke"
                    points={pairs(stroke.points)}
                    fill="none"
                    stroke={stroke.color}
                    strokeWidth={stroke.size * 6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ),
              )}
            </svg>
            <p className="note-author">{data.author}</p>
            {showDock && variant === 'board' ? (
              <NoteToolbar
                tool={tool}
                pen={pen}
                note={data}
                armed={armed}
                onTool={(next) => {
                  setArmed(false)
                  onTool(next)
                }}
                onPen={onPen}
                onPaper={(id) => note.set('color', id)}
                onUndo={() => undoStroke(note)}
                onDelete={() => {
                  if (!armed) {
                    setArmed(true)
                    return
                  }
                  onDelete()
                }}
              />
            ) : null}
            {selected && variant === 'board' && mode === 'tablet' ? (
              <button type="button" className="resize" aria-label="Zmień rozmiar" onPointerDown={onResizeDown} />
            ) : null}
          </div>
        </div>
      </div>
    </article>
  )
}

function pairs(points: number[]) {
  let value = ''
  for (let index = 0; index < points.length; index += 2) {
    value += `${points[index] ?? 0},${points[index + 1] ?? 0} `
  }
  return value
}
