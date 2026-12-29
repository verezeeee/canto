import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Agent } from '../shared/agents'
import { CloseIcon, ExpandIcon } from './icons'
import { fitFont, gridFor, type Grid } from './scene'
import { getTerminal, measureCell } from './terminals'

export const STATE_LABEL: Record<Agent['state'], string> = {
  ready: 'Pronto',
  working: 'Trabalhando',
  waiting: 'Esperando você',
  done: 'Terminou',
  ended: 'Encerrado'
}

/** Espaço em volta do terminal dentro da peça, a 100%. */
const PAD = { x: 20, y: 46 }
const COMPACT_ZOOM = 0.6
export const DEFAULT_SIZE = { width: 560, height: 360 }

export const agentGrid = (width: number, height: number): Grid => gridFor(width - PAD.x, height - PAD.y, measureCell())

type Props = {
  agent: Agent
  /** Posição na tela, já com zoom. */
  box: { left: number; top: number; width: number; height: number }
  zoom: number
  big: boolean
  onBig(on: boolean): void
  onEnd(): void
  onReopen(cols: number, rows: number): Promise<string | null>
  onFocus(focused: boolean): void
}

export function AgentCard({ agent, box, zoom, big, onBig, onEnd, onReopen, onFocus }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bigSize, setBigSize] = useState({ width: 0, height: 0 })
  const { id, state } = agent
  const scale = big ? 1 : zoom
  const width = big ? bigSize.width : box.width / zoom
  const height = big ? bigSize.height : box.height / zoom
  const compact = !big && zoom < COMPACT_ZOOM
  const grid = agentGrid(width, height)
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
    if (state !== 'ended') void window.canto.agents.attach(id, gridRef.current.cols, gridRef.current.rows)
    return () => {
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
  const reopen = async () => setError(await onReopen(grid.cols, grid.rows))

  return (
    <article ref={card} className={`agent${big ? ' is-big' : ''}${compact ? ' is-compact' : ''}`} style={style} aria-label={`Agente ${agent.name}`}>
      <header>
        <span className={`dot dot-${state}`} role="img" aria-label={STATE_LABEL[state]} title={STATE_LABEL[state]} />
        <strong>{agent.name}</strong>
        <span className="agent-folder">{compact ? STATE_LABEL[state] : agent.folder.split('/').pop()}</span>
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
            <strong>Encerrar {agent.name}?</strong> O que ele estiver fazendo para agora.
          </p>
          <button type="button" className="danger" onClick={onEnd}>Encerrar</button>
          <button type="button" autoFocus onClick={() => setAsking(false)}>Cancelar</button>
        </div>
      ) : (
        state === 'ended' && !compact && (
          <div className="agent-notice">
            <p>{error ?? 'A sessão acabou.'}</p>
            <button type="button" onClick={() => void reopen()}>Abrir de novo</button>
          </div>
        )
      )}
    </article>
  )
}
