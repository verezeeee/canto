import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Agent, AgentKind } from '../shared/agents'
import { STATE_LABEL } from './AgentCard'

type Props = {
  away: Agent[]
  onCreate(name: string, folder: string, kind: AgentKind): Promise<string | null>
  onShow(id: string): void
  onClose(): void
}

const LAST_FOLDER = 'canto.pasta'

export function AgentMenu({ away, onCreate, onShow, onClose }: Props) {
  const [name, setName] = useState('')
  const [folder, setFolder] = useState(() => localStorage.getItem(LAST_FOLDER) ?? '~/workspace')
  const [kind, setKind] = useState<AgentKind>('claude')
  const [folders, setFolders] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void window.canto.agents.folders().then(setFolders)
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('pointerdown', outside, true)
    return () => window.removeEventListener('pointerdown', outside, true)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const failure = await onCreate(name, folder, kind)
    setBusy(false)
    setError(failure)
    if (!failure) localStorage.setItem(LAST_FOLDER, folder)
  }

  return (
    <div
      ref={root}
      className="agent-menu"
      role="dialog"
      aria-label="Agentes"
      onKeyDown={e => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        onClose()
      }}
    >
      {away.length > 0 && (
        <section>
          <h2>Agentes fora do quadro</h2>
          <ul>
            {away.map(a => (
              <li key={a.id}>
                <span className={`dot dot-${a.state}`} role="img" aria-label={STATE_LABEL[a.state]} />
                <span>{a.name}</span>
                <button type="button" onClick={() => onShow(a.id)}>Pôr no quadro</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <form onSubmit={submit}>
        <h2>Novo agente</h2>
        <label>
          Nome
          <input autoFocus required maxLength={40} value={name} onChange={e => setName(e.target.value)} />
        </label>
        <label>
          Pasta
          <input required list="pastas" value={folder} spellCheck={false} onChange={e => setFolder(e.target.value)} />
          <datalist id="pastas">{folders.map(f => <option key={f} value={f} />)}</datalist>
        </label>
        <fieldset>
          <legend>Abrir com</legend>
          <label>
            <input type="radio" name="kind" checked={kind === 'claude'} onChange={() => setKind('claude')} /> Claude Code
          </label>
          <label>
            <input type="radio" name="kind" checked={kind === 'terminal'} onChange={() => setKind('terminal')} /> Só terminal
          </label>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Criando...' : 'Criar agente'}</button>
      </form>
    </div>
  )
}
