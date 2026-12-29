import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Activity, Notes } from '../shared/types'
import { Reminders } from './Reminders'
import { createSaver } from './saver'
import './theme.css'

const LOAD_FAILED = 'Não consegui ler o arquivo de notas. Saia do Canto pela bandeja e abra de novo.'

function Panel() {
  const [notes, setNotes] = useState<Notes | null>(null)
  const [loadWarning, setLoadWarning] = useState<string | null>(null)
  const [saveWarning, setSaveWarning] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [activity, setActivity] = useState<Activity>({ pinned: false, dragging: false, editing: false })
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef<Notes | null>(null)
  const [saver] = useState(() => createSaver(window.canto.save, setSaveWarning))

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
      if (focusInput) input.current?.focus()
    })
    window.canto.onClosing(() => {
      setOpen(false)
      void saver.flush()
    })
    window.canto.onFlush(saver.flush)
  }, [saver])

  useEffect(() => window.canto.activity(activity), [activity])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) window.canto.requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const change = (part: Partial<Notes>) => {
    if (!latest.current) return
    latest.current = { ...latest.current, ...part }
    setNotes(latest.current)
    saver.change(latest.current)
  }

  const warning = saveWarning ?? loadWarning
  return (
    <main className={open ? 'sheet is-open' : 'sheet'}>
      {warning && <p role="alert" className="warning">{warning}</p>}
      {notes && (
        <Reminders
          list={notes.reminders}
          onChange={reminders => change({ reminders })}
          onDraft={editing => setActivity(a => ({ ...a, editing }))}
          inputRef={input}
        />
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Panel />)
