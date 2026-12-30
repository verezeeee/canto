import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Agent } from '../shared/agents'
import { CloseIcon, ExpandIcon } from './icons'
import { fitFont, gridFor, type Grid } from './scene'
import { getTerminal, measureCell, onLost, safePaste } from './terminals'

export const STATE_LABEL: Record<Agent['state'], string> = {
  ready: 'Pronto',
  working: 'Trabalhando',
  waiting: 'Esperando você',
  done: 'Terminou',
  ended: 'Encerrado'
}

/** "Só terminal" não tem trabalho a acompanhar: está aberto ou encerrado. */
export const stateLabel = (a: Agent): string => (a.kind === 'terminal' && a.state !== 'ended' ? 'Aberto' : STATE_LABEL[a.state])

const RETRIES = 3
const RETRY_MS = 1000

/** Espaço em volta do terminal dentro da peça, a 100%. */
const PAD = { x: 20, y: 46 }
const COMPACT_ZOOM = 0.6
export const DEFAULT_SIZE = { width: 560, height: 360 }

export const agentGrid = (width: number, height: number): Grid => gridFor(width - PAD.x, height - PAD.y, measureCell())

type Props = {
  agent: Agent
  /** Quantas notas estão ligadas a ele. */
  notes: number
  /** Uma corda está sendo solta sobre ele. */
  target: boolean
  /** Posição na tela, já com zoom. */
  box: { left: number; top: number; width: number; height: number }
  zoom: number
  big: boolean
  onBig(on: boolean): void
  /** Mensagem para mostrar quando não deu para encerrar. */
  onEnd(): Promise<string | null>
  onReopen(cols: number, rows: number): Promise<string | null>
  onFocus(focused: boolean): void
}

export function AgentCard({ agent, notes, target, box, zoom, big, onBig, onEnd, onReopen, onFocus }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unlinked, setUnlinked] = useState(false)
  const [opening, setOpening] = useState(false)
  const [bigSize, setBigSize] = useState({ width: 0, height: 0 })
  const { id, state } = agent
  const scale = big ? 1 : zoom
  const width = big ? bigSize.width : box.width / zoom
  const height = big ? bigSize.height : box.height / zoom
  const compact = !big && zoom < COMPACT_ZOOM
  const grid = agentGrid(width, height)
  const relink = useRef(() => {})
  const gridRef = useRef(grid)
  gridRef.current = grid

  useLayoutEffect(() => {
    if (!big || !card.current) return
    const measure = () => setBigSize({ width: card.current!.clientWidth, height: card.current!.clientHeight })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(card.current)
    return () => watch.disconnect()
  }, [big])

  useEffect(() => {
    const term = getTerminal(id)
    if (term.element) host.current!.append(term.element)
    else term.open(host.current!)
    const focus = () => onFocus(true)
    const blur = () => onFocus(false)
    term.textarea?.addEventListener('focus', focus)
    term.textarea?.addEventListener('blur', blur)
    let gone = false
    const link = async () => {
      for (let i = 0; i < RETRIES && !gone; i++) {
        const result = await window.canto.agents.attach(id, gridRef.current.cols, gridRef.current.rows)
        if (result !== 'unreachable') return setUnlinked(false)
        await new Promise(r => setTimeout(r, RETRY_MS))
      }
      if (!gone) setUnlinked(true)
    }
    relink.current = () => void link()
    const forget = onLost(id, relink.current)
    const paste = (e: ClipboardEvent) => safePaste(e, id)
    host.current!.addEventListener('paste', paste, true)
    const body = host.current!
    if (state !== 'ended') void link()
    return () => {
      gone = true
      forget()
      body.removeEventListener('paste', paste, true)
      term.textarea?.removeEventListener('focus', focus)
      term.textarea?.removeEventListener('blur', blur)
      onFocus(false)
    }
  }, [id])

  // A letra muda na hora; o tmux só é avisado quando o tamanho assenta.
  useEffect(() => {
    if (width <= 0) return
    const term = getTerminal(id)
    term.options.fontSize = fitFont(grid, (width - PAD.x) * scale, (height - PAD.y) * scale, measureCell())
    const timer = setTimeout(() => {
      term.resize(grid.cols, grid.rows)
      window.canto.agents.resize(id, grid.cols, grid.rows)
    }, 120)
    return () => clearTimeout(timer)
  }, [id, grid.cols, grid.rows, width, height, scale])

  const style = (big ? {} : { ...box, '--z': zoom }) as CSSProperties
  // Logo depois de ligar o computador, o WSL pode levar dezenas de segundos para responder.
  const reopen = async () => {
    setOpening(true)
    setError(null)
    setError(await onReopen(grid.cols, grid.rows).catch(() => 'Não consegui abrir. Tente de novo.'))
    setOpening(false)
  }

  return (
    <article ref={card} className={`agent${big ? ' is-big' : ''}${compact ? ' is-compact' : ''}${target ? ' is-target' : ''}`} style={style} aria-label={`Agente ${agent.name}`}>
      <header>
        <span className={`dot dot-${state}`} role="img" aria-label={stateLabel(agent)} title={stateLabel(agent)} />
        <strong>{agent.name}</strong>
        <span className="agent-folder">{compact ? stateLabel(agent) : agent.folder.split('/').pop()}</span>
        {!compact && notes > 0 && (
          <span className="agent-notes" title="O Claude recebe as notas ligadas na sua próxima mensagem">
            {notes === 1 ? '1 nota' : `${notes} notas`}
          </span>
        )}
        {!compact && (
          <span className="agent-actions">
            <button type="button" aria-label={big ? 'Voltar ao quadro' : 'Ampliar agente'} title={big ? 'Voltar ao quadro' : 'Ampliar agente'} onClick={() => onBig(!big)}>
              <ExpandIcon />
            </button>
            <button type="button" aria-label={`Encerrar ${agent.name}`} title="Encerrar" onClick={() => setAsking(true)}>
              <CloseIcon />
            </button>
          </span>
        )}
      </header>
      <div className="agent-body" ref={host} onMouseDown={() => setTimeout(() => getTerminal(id).focus())} />
      {asking ? (
        <div className="agent-notice" role="alertdialog" aria-label={`Encerrar ${agent.name}?`}>
          <p>
            {error ?? (
              <>
                <strong>Encerrar {agent.name}?</strong> O que ele estiver fazendo para agora.
              </>
            )}
          </p>
          <button type="button" className="danger" onClick={() => void onEnd().then(setError)}>Encerrar</button>
          <button type="button" autoFocus onClick={() => {
            setAsking(false)
            setError(null)
          }}>Cancelar</button>
        </div>
      ) : state !== 'ended' && unlinked && !compact ? (
        <div className="agent-notice">
          <p>Perdi a ligação com o WSL. O agente pode continuar trabalhando.</p>
          <button type="button" onClick={() => relink.current()}>Reconectar</button>
        </div>
      ) : (
        state === 'ended' && !compact && (
          <div className="agent-notice">
            <p role="status">{opening ? 'Falando com o WSL. Pode demorar se o computador acabou de ligar.' : (error ?? 'A sessão acabou.')}</p>
            <button type="button" disabled={opening} onClick={() => void reopen()}>{opening ? 'Abrindo…' : 'Abrir de novo'}</button>
          </div>
        )
      )}
    </article>
  )
}
