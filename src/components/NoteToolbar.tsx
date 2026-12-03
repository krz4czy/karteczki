import { Eraser, Pencil, Trash2, Type, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { PAPERS, PENS, paperById } from '../lib/palette.ts'
import type { NoteView } from '../lib/notes.ts'
import { cn } from '../lib/utils.ts'

export type Tool = 'text' | 'draw' | 'erase'

type NoteToolbarProps = {
  tool: Tool
  pen: string
  note: NoteView
  armed: boolean
  onTool: (tool: Tool) => void
  onPen: (color: string) => void
  onPaper: (id: string) => void
  onUndo: () => void
  onDelete: () => void
}

export function NoteToolbar({
  tool,
  pen,
  note,
  armed,
  onTool,
  onPen,
  onPaper,
  onUndo,
  onDelete,
}: NoteToolbarProps) {
  const ink = paperById(note.color).ink
  return (
    <div className="note-dock" style={{ color: ink }}>
      <div className="dock-row">
        <ToolButton label="Pisanie" pressed={tool === 'text'} onClick={() => onTool('text')}>
          <Type aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Rysunek" pressed={tool === 'draw'} onClick={() => onTool('draw')}>
          <Pencil aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Gumka" pressed={tool === 'erase'} onClick={() => onTool('erase')}>
          <Eraser aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Cofnij kreskę" onClick={onUndo}>
          <Undo2 aria-hidden="true" />
        </ToolButton>
        <ToolButton label={armed ? 'Potwierdź usunięcie' : 'Usuń karteczkę'} pressed={armed} danger onClick={onDelete}>
          <Trash2 aria-hidden="true" />
          {armed ? <span>Usuń?</span> : null}
        </ToolButton>
      </div>
      <div className="dock-row" role="group" aria-label="Kolor karteczki">
        {PAPERS.map((paper) => (
          <button
            key={paper.id}
            type="button"
            className={cn('swatch', note.color === paper.id && 'is-on')}
            style={{ background: paper.face }}
            aria-label={paper.name}
            aria-pressed={note.color === paper.id}
            onClick={() => onPaper(paper.id)}
          />
        ))}
        {tool !== 'text'
          ? PENS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn('swatch pen', pen === item.color && 'is-on')}
                style={{ background: item.color }}
                aria-label={`Atrament: ${item.name}`}
                aria-pressed={pen === item.color}
                onClick={() => onPen(item.color)}
              />
            ))
          : null}
      </div>
    </div>
  )
}

function ToolButton({
  label,
  pressed,
  danger,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  danger?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={cn('tool-btn', pressed && 'is-on', danger && 'is-danger')}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
