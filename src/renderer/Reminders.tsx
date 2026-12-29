import { useState, type ClipboardEvent, type KeyboardEvent, type RefObject } from 'react'
import { add, clearDone, toggle } from '../shared/reminders'
import type { Reminder } from '../shared/types'

type Props = {
  list: Reminder[]
  onChange(list: Reminder[]): void
  onDraft(hasText: boolean): void
  inputRef: RefObject<HTMLInputElement>
}

export function Reminders({ list, onChange, onDraft, inputRef }: Props) {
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
    <section
      className="reminders"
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
  )
}
