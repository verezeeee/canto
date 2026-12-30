import { useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { cornerByKey, nearestCorner, type Corner } from '../shared/corner'
import { add, clearDone, toggle } from '../shared/reminders'
import type { Reminder } from '../shared/types'
import { GripIcon } from './icons'

type Props = {
  list: Reminder[]
  onChange(list: Reminder[]): void
  onDraft(hasText: boolean): void
  inputRef: RefObject<HTMLInputElement>
  corner: Corner
  onCorner(corner: Corner): void
}

export function Reminders({ list, onChange, onDraft, inputRef, corner, onCorner }: Props) {
  const card = useRef<HTMLElement>(null)
  const [drag, setDrag] = useState<{ x: number; y: number; dx: number; dy: number; to: Corner } | null>(null)
  /** Onde o cartão foi solto, para deslizar dali até o canto. */
  const from = useRef<DOMRect | null>(null)
  useLayoutEffect(() => {
    const [old, el] = [from.current, card.current]
    from.current = null
    if (!old || !el || drag || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const now = el.getBoundingClientRect()
    el.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
  }, [corner, drag])

  const onMove = (e: PointerEvent) => {
    if (!drag || !card.current) return
    const area = card.current.parentElement!.getBoundingClientRect()
    const box = card.current.getBoundingClientRect()
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y]
    // O cursor decide: o cartão pode ser alto demais para o centro dele passar da metade.
    setDrag({ ...drag, dx, dy, to: nearestCorner({ x: box.x + box.width / 2 - area.x, y: e.clientY - area.y }, area) })
  }
  const drop = () => {
    if (!drag || !card.current) return
    from.current = card.current.getBoundingClientRect()
    setDrag(null)
    if (drag.to !== corner) onCorner(drag.to)
  }
  const onGripKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && drag) {
      e.preventDefault()
      setDrag(null)
      return
    }
    const next = cornerByKey(corner, e.key)
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    from.current = card.current!.getBoundingClientRect()
    if (next !== corner) onCorner(next)
  }

  const [draft, setDraft] = useState('')

  const update = (text: string) => {
    setDraft(text)
    onDraft(text !== '')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      const next = add(list, draft, crypto.randomUUID())
      if (next !== list) onChange(next)
      update('')
    }
    if (e.key === 'Escape' && draft) {
      e.preventDefault()
      update('')
    }
  }

  // O campo nativo apaga a quebra de linha e gruda as palavras.
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    if (!/[\r\n]/.test(text)) return
    e.preventDefault()
    const { selectionStart, selectionEnd, value } = e.currentTarget
    const start = selectionStart ?? value.length
    update(value.slice(0, start) + text.replace(/\s+/g, ' ').trim() + value.slice(selectionEnd ?? start))
  }

  return (
    <>
    {drag && <div className={`reminders-target at-${drag.to}`} />}
    <section
      ref={card}
      className={`reminders at-${corner}${drag ? ' is-moving' : ''}`}
      style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
      aria-label="Lembretes"
      onClick={e => {
        if (!(e.target as HTMLElement).closest('label, button, input')) inputRef.current?.focus()
      }}
    >
      <input
        ref={inputRef}
        className="reminders-input"
        placeholder="Novo lembrete"
        aria-label="Novo lembrete"
        value={draft}
        onChange={e => update(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
      />
      <button
        type="button"
        className="reminders-grip"
        aria-label="Mover lembretes"
        title="Arraste para outro canto"
        onPointerDown={e => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          setDrag({ x: e.clientX, y: e.clientY, dx: 0, dy: 0, to: corner })
        }}
        onPointerMove={onMove}
        onPointerUp={drop}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={onGripKey}
      >
        <GripIcon />
      </button>
      {list.length === 0 ? (
        <p className="reminders-empty">Escreva um lembrete e tecle Enter.</p>
      ) : (
        <ul className="reminders-list">
          {list.map(r => (
            <li key={r.id}>
              <label className={r.done ? 'is-done' : undefined}>
                <input type="checkbox" checked={r.done} onChange={() => onChange(toggle(list, r.id))} />
                <span>
                  {r.text}
                  {r.by && <small>por {r.by}</small>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {list.some(r => r.done) && (
        <button type="button" className="reminders-clear" onClick={() => onChange(clearDone(list))}>
          Limpar feitos
        </button>
      )}
    </section>
    </>
  )
}
