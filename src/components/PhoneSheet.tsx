import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import * as Y from 'yjs'
import { readNote, undoStroke } from '../lib/notes.ts'
import { NoteCard } from './NoteCard.tsx'
import { NoteToolbar, type Tool } from './NoteToolbar.tsx'
import { Button } from './ui/button.tsx'

type PhoneSheetProps = {
  doc: Y.Doc
  note: Y.Map<unknown>
  tool: Tool
  pen: string
  hint: string | null
  corkRef: RefObject<HTMLElement | null>
  onClose: () => void
  onTool: (tool: Tool) => void
  onPen: (color: string) => void
  onDelete: () => void
  onEditing: (active: boolean) => void
}

export function PhoneSheet(props: PhoneSheetProps) {
  const { doc, note, tool, pen, hint, corkRef, onClose, onTool, onPen, onDelete, onEditing } = props
  const data = readNote(note)
  return (
    <div className="sheet-root">
      <button type="button" className="sheet-dim" aria-label="Zamknij edytor" onClick={onClose} />
      <section className="sheet" role="dialog" aria-label="Edycja karteczki">
        <div className="sheet-head">
          <p>Karteczka {data.author ? `· ${data.author}` : ''}</p>
          <Button size="sm" variant="secondary" onClick={onClose}>
            <X aria-hidden="true" />
            Gotowe
          </Button>
        </div>
        <SheetTools note={note} tool={tool} pen={pen} onTool={onTool} onPen={onPen} onDelete={onDelete} />
        <div className="sheet-body">
          <NoteCard
            doc={doc}
            note={note}
            variant="sheet"
            mode="phone"
            selected
            tool={tool}
            pen={pen}
            hint={hint}
            corkRef={corkRef}
            onSelect={() => undefined}
            onTool={onTool}
            onPen={onPen}
            onDelete={onDelete}
            onEditing={onEditing}
          />
        </div>
      </section>
    </div>
  )
}

function SheetTools({
  note,
  tool,
  pen,
  onTool,
  onPen,
  onDelete,
}: {
  note: Y.Map<unknown>
  tool: Tool
  pen: string
  onTool: (tool: Tool) => void
  onPen: (color: string) => void
  onDelete: () => void
}) {
  const [version, setVersion] = useState(0)
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    const bump = () => setVersion((value) => value + 1)
    note.observeDeep(bump)
    return () => note.unobserveDeep(bump)
  }, [note])
  const data = readNote(note)
  void version
  return (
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
  )
}
