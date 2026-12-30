import './assetPath'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@xterm/xterm/css/xterm.css'
import { applyRequest, type Agent } from '../shared/agents'
import type { Corner } from '../shared/corner'
import type { Activity, Notes, Reminder, Scene } from '../shared/types'
import { Board, type AddNote } from './Board'
import { CloseIcon, ExpandIcon, PinIcon } from './icons'
import { Reminders } from './Reminders'
import { createSaver } from './saver'
import { getTerminal } from './terminals'
import './theme.css'

const LOAD_FAILED = 'Não consegui ler o arquivo de notas. Saia do Canto pela bandeja e abra de novo.'

const NO_AGENTS: Agent[] = []

function Panel() {
  const [notes, setNotes] = useState<Notes | null>(null)
  const [loadWarning, setLoadWarning] = useState<string | null>(null)
  const [saveWarning, setSaveWarning] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [corner, setCorner] = useState<Corner>('top-left')
  const [update, setUpdate] = useState<string | null>(null)
  const [installing, setInstalling] = useState(false)
  const [draft, setDraft] = useState(false)
  const [drawing, setDrawing] = useState<Pick<Activity, 'dragging' | 'editing'>>({ dragging: false, editing: false })
  const input = useRef<HTMLInputElement>(null)
  const wantsFocus = useRef(false)
  const bigAgent = useRef<string | null>(null)
  const onBig = useCallback((id: string | null) => void (bigAgent.current = id), [])
  const latest = useRef<Notes | null>(null)
  const addNote = useRef<AddNote | null>(null)
  const [saver] = useState(() => createSaver(window.canto.save, setSaveWarning))

  const save = useCallback(
    (part: Partial<Notes>) => {
      if (!latest.current) return
      latest.current = { ...latest.current, ...part }
      saver.change(latest.current)
    },
    [saver]
  )
  const changeAgents = useCallback(
    (change: (agents: Agent[]) => Agent[]) => {
      const old = latest.current?.agents ?? []
      const agents = change(old)
      if (!latest.current || agents === old) return
      save({ agents })
      setNotes(latest.current)
    },
    [save]
  )

  // O pedido de foco pode chegar antes de as notas aparecerem.
  const focusField = () => {
    if (!wantsFocus.current || !input.current) return
    wantsFocus.current = false
    if (bigAgent.current) getTerminal(bigAgent.current).focus()
    else input.current.focus()
  }
  useEffect(focusField, [notes])

  useEffect(() => {
    // O canto vem antes, para os lembretes não pularem de lugar ao abrir.
    const place = window.canto.corner().catch((): Corner => 'top-left')
    Promise.all([window.canto.load(), place]).then(
      ([r, saved]) => {
        setCorner(saved)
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
    window.canto.onUpdate(version => {
      setUpdate(version)
      setInstalling(false)
    })
    void window.canto.expanded().then(setExpanded)
    window.canto.agents.onState((id, state) =>
      changeAgents(list => (list.some(a => a.id === id && a.state !== state) ? list.map(a => (a.id === id ? { ...a, state } : a)) : list))
    )
    window.canto.agents.onRequest(async request => {
      if (!latest.current) return false
      if (request.type === 'note') return !!addNote.current?.(request) && saver.flush()
      const next = applyRequest(latest.current, request)
      if (next !== latest.current) {
        save({ reminders: next.reminders })
        setNotes(latest.current)
      }
      return saver.flush()
    })
  }, [saver])

  useEffect(
    () => window.canto.activity({ pinned, dragging: drawing.dragging, editing: drawing.editing || draft }),
    [pinned, drawing, draft]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.('.agent')) return
      if (e.key === 'Escape' && !e.defaultPrevented) window.canto.requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
      {update && (
        <div className="update" role="status">
          <button
            type="button"
            className="update-go"
            disabled={installing}
            title="Fecha, instala e reabre. Notas e agentes continuam."
            onClick={() => {
              setInstalling(true)
              window.canto.installUpdate()
              // Se o Windows barrar o instalador, o Canto continua aberto e o botão volta.
              setTimeout(() => setInstalling(false), 5000)
            }}
          >
            {installing ? 'Atualizando…' : `Atualizar para ${update}`}
          </button>
          <button type="button" className="update-later" aria-label="Agora não" title="Agora não" onClick={() => setUpdate(null)}>
            <CloseIcon />
          </button>
        </div>
      )}
      {notes && (
        <div className={`columns notes-${corner}`}>
          <Reminders list={notes.reminders} onChange={onReminders} onDraft={setDraft} inputRef={input} corner={corner}
            onCorner={next => {
              setCorner(next)
              window.canto.setCorner(next)
            }}
          />
          <Board
            initial={notes.scene}
            agents={notes.agents ?? NO_AGENTS}
            onAgents={changeAgents}
            onBig={onBig}
            addNote={addNote}
            notesSide={corner.endsWith('left') ? 'left' : 'right'}
            onChange={onScene}
            onActivity={setDrawing}
            pin={
              <>
              <button
                type="button"
                className="tool tool-expand"
                aria-label="Ampliar"
                title="Ampliar"
                aria-pressed={expanded}
                onClick={() => {
                  setExpanded(!expanded)
                  window.canto.setExpanded(!expanded)
                }}
              >
                <ExpandIcon />
              </button>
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
              </>
            }
          />
        </div>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Panel />)
