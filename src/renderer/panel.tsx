import './assetPath'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Activity, Notes, Reminder, Scene } from '../shared/types'
import { Board } from './Board'
import { PinIcon } from './icons'
import { Reminders } from './Reminders'
import { createSaver } from './saver'
import './theme.css'

const LOAD_FAILED = 'Não consegui ler o arquivo de notas. Saia do Canto pela bandeja e abra de novo.'

function Panel() {
  const [notes, setNotes] = useState<Notes | null>(null)
  const [loadWarning, setLoadWarning] = useState<string | null>(null)
  const [saveWarning, setSaveWarning] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [draft, setDraft] = useState(false)
  const [drawing, setDrawing] = useState<Pick<Activity, 'dragging' | 'editing'>>({ dragging: false, editing: false })
  const input = useRef<HTMLInputElement>(null)
  const wantsFocus = useRef(false)
  const latest = useRef<Notes | null>(null)
  const [saver] = useState(() => createSaver(window.canto.save, setSaveWarning))

  // O pedido de foco pode chegar antes de as notas aparecerem.
  const focusField = () => {
    if (!wantsFocus.current || !input.current) return
    wantsFocus.current = false
    input.current.focus()
  }
  useEffect(focusField, [notes])

  useEffect(() => {
    window.canto.load().then(
      r => {
        latest.current = r.notes
        setNotes(r.notes)
        setLoadWarning(r.warning)
      },
      () => setLoadWarning(LOAD_FAILED)
    )
    window.canto.onOpen(focusInput => {
      setOpen(true)
      wantsFocus.current = focusInput
      focusField()
    })
    window.canto.onClosing(() => {
      setOpen(false)
      void saver.flush()
    })
    window.canto.onFlush(saver.flush)
  }, [saver])

  useEffect(
    () => window.canto.activity({ pinned, dragging: drawing.dragging, editing: drawing.editing || draft }),
    [pinned, drawing, draft]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) window.canto.requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const save = useCallback(
    (part: Partial<Notes>) => {
      if (!latest.current) return
      latest.current = { ...latest.current, ...part }
      saver.change(latest.current)
    },
    [saver]
  )
  const onScene = useCallback((scene: Scene) => save({ scene }), [save])
  const onReminders = (reminders: Reminder[]) => {
    save({ reminders })
    setNotes(latest.current)
  }

  const warning = saveWarning ?? loadWarning
  return (
    <main className={open ? 'sheet is-open' : 'sheet'}>
      {warning && (
        <p role="alert" className="warning">
          {warning}
        </p>
      )}
      {notes && (
        <div className="columns">
          <Reminders list={notes.reminders} onChange={onReminders} onDraft={setDraft} inputRef={input} />
          <Board
            initial={notes.scene}
            onChange={onScene}
            onActivity={setDrawing}
            pin={
              <button
                type="button"
                className="tool tool-pin"
                aria-label="Manter aberto"
                title="Manter aberto"
                aria-pressed={pinned}
                onClick={() => setPinned(!pinned)}
              >
                <PinIcon />
              </button>
            }
          />
        </div>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Panel />)
