import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { Rect, Sticky } from './scene'

type Props = {
  note: Sticky
  box: Rect
  zoom: number
  editing: boolean
  onText(text: string): void
  /** `byKey`: saiu pelo teclado, sem clicar em outro lugar. */
  onDone(byKey: boolean): void
}

export function StickyCard({ note, box, zoom, editing, onText, onDone }: Props) {
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!editing || !field.current) return
    field.current.focus({ preventScroll: true })
    field.current.setSelectionRange(field.current.value.length, field.current.value.length)
  }, [editing])

  const clipped = useMemo(() => stickyHeight(note.text, note.width, note.by) > note.height + 1, [note.text, note.width, note.height, note.by])

  return (
    <article
      className="sticky"
      aria-label="Nota"
      style={
        {
          left: box.x,
          top: box.y,
          width: box.width,
          height: box.height,
          transform: note.angle && `rotate(${note.angle}rad)`,
          '--z': zoom
        } as CSSProperties
      }
    >
      {editing ? (
        <textarea
          ref={field}
          className="sticky-text"
          aria-label="Texto da nota"
          defaultValue={note.text}
          maxLength={MAX_TEXT}
          spellCheck={false}
          onChange={e => onText(e.target.value)}
          onBlur={() => onDone(false)}
          onKeyDown={e => {
            e.stopPropagation()
            if (e.key !== 'Escape') return
            e.preventDefault()
            e.nativeEvent.stopImmediatePropagation()
            onDone(true)
          }}
        />
      ) : (
        <div className={clipped ? 'sticky-text is-clipped' : 'sticky-text'}>{note.text}</div>
      )}
      {note.by && <small>por {note.by}</small>}
    </article>
  )
}

/** O que cabe em um envio ao Claude; ver MAX_CONTEXT em notas_mcp.py. */
const MAX_TEXT = 8000

let ruler: HTMLElement | null = null
/** Altura que a nota precisa para mostrar o texto inteiro, a 100%. */
export function stickyHeight(text: string, width: number, by?: string): number {
  if (!ruler) {
    ruler = document.createElement('div')
    ruler.className = 'sticky sticky-ruler'
    ruler.setAttribute('aria-hidden', 'true')
    ruler.append(Object.assign(document.createElement('div'), { className: 'sticky-text' }), document.createElement('small'))
    document.body.append(ruler)
  }
  ruler.style.width = `${width}px`
  // Quebra de linha no fim só ocupa espaço se houver algo depois.
  ruler.children[0].textContent = `${text}\u200b`
  ruler.children[1].textContent = by ? `por ${by}` : ''
  return Math.ceil(ruler.scrollHeight)
}
