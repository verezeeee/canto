import { CaptureUpdateAction, convertToExcalidrawElements, Excalidraw, getSceneVersion, restore } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from '@excalidraw/excalidraw/types'
import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { Agent, AgentKind } from '../shared/agents'
import type { Activity, Scene } from '../shared/types'
import { AgentCard, agentGrid, DEFAULT_SIZE } from './AgentCard'
import { AgentMenu } from './AgentMenu'
import { AgentIcon, ICONS } from './icons'
import { agentFrames, toScene, TOOLS, type Frame, type ToolType } from './scene'
import { dropTerminal, getTerminal } from './terminals'

const GRID = 20
/** O quadro começa sob a nota; a rolagem é guardada em relação à área livre ao lado dela. */
const NOTE_WIDTH = 264
const INK = '#1D1D1F'

// Também desliga os atalhos correspondentes: abrir, salvar, limpar tudo, trocar tema.
const UI: ExcalidrawProps['UIOptions'] = {
  tools: { image: false },
  canvasActions: {
    changeViewBackgroundColor: false,
    clearCanvas: false,
    export: false,
    loadScene: false,
    saveToActiveFile: false,
    toggleTheme: false,
    saveAsImage: false
  }
}

type Props = {
  initial: Scene
  agents: Agent[]
  onAgents(change: (agents: Agent[]) => Agent[]): void
  onChange(scene: Scene): void
  onActivity(a: Pick<Activity, 'dragging' | 'editing'>): void
  pin: ReactNode
  /** Agente ampliado sobre a folha: é ele que recebe o teclado ao abrir. */
  onBig(agentId: string | null): void
}

function initialData(scene: Scene): ExcalidrawProps['initialData'] {
  const { scrollY, zoom } = scene.appState
  const scrollX = scene.appState.scrollX + NOTE_WIDTH / zoom
  const data = restore(
    {
      elements: scene.elements as never,
      files: scene.files as never,
      appState: {
        scrollX,
        scrollY,
        zoom: { value: zoom } as never,
        viewBackgroundColor: 'transparent',
        currentItemStrokeColor: INK
      }
    },
    null,
    null
  )
  return { ...data, scrollToContent: false }
}

function BoardView({ initial, agents, onAgents, onChange, onActivity, pin, onBig }: Props) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null)
  const [data] = useState(() => initialData(initial))
  const [tool, setTool] = useState<string>('selection')
  const [view, setView] = useState(() => ({ ...initial.appState, scrollX: initial.appState.scrollX + NOTE_WIDTH / initial.appState.zoom }))
  const [dragging, setDragging] = useState(false)
  const [editing, setEditing] = useState(false)
  const seen = useRef<string | null>(null)
  const [frames, setFrames] = useState<Frame[]>(() => agentFrames(initial.elements as never, new Set(agents.map(a => a.id))))
  const [inTerminal, setInTerminal] = useState(false)
  const [big, setBig] = useState<string | null>(null)
  useEffect(() => onBig(big), [big, onBig])
  const [menu, setMenu] = useState(false)
  const known = useRef(new Set<string>())
  known.current = new Set(agents.map(a => a.id))

  useEffect(() => onActivity({ dragging, editing: editing || inTerminal || menu }), [dragging, editing, inTerminal, menu, onActivity])

  useEffect(() => {
    const down = () => setDragging(true)
    const up = () => setDragging(false)
    window.addEventListener('pointerdown', down, true)
    for (const e of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(e, up, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      for (const e of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(e, up, true)
    }
  }, [])

  const refreshFrames = (elements: readonly unknown[]) => {
    const next = agentFrames(elements as never, known.current)
    setFrames(old => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
  }

  /** Põe a peça no centro da área livre, ao lado da nota. */
  const addFrame = (agentId: string) => {
    if (!api) return
    const s = api.getAppState()
    const { width, height } = DEFAULT_SIZE
    const [rect] = convertToExcalidrawElements([
      {
        type: 'rectangle',
        x: (NOTE_WIDTH + s.width) / 2 / s.zoom.value - s.scrollX - width / 2,
        y: s.height / 2 / s.zoom.value - s.scrollY - height / 2,
        width,
        height,
        strokeColor: 'transparent', // a borda é da peça, com cantos arredondados
        backgroundColor: '#ffffff',
        fillStyle: 'solid',
        strokeWidth: 1,
        roughness: 0,
        customData: { agentId }
      }
    ])
    known.current.add(agentId)
    const elements = [...api.getSceneElements(), rect]
    api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY })
    refreshFrames(elements)
  }

  const open = async (agent: Pick<Agent, 'id' | 'name' | 'folder' | 'kind'>, cols: number, rows: number) => {
    const result = await window.canto.agents.open(agent, cols, rows)
    if (!result.ok) return result.error
    onAgents(list => [...list.filter(a => a.id !== agent.id), result.agent])
    return null
  }

  const create = async (name: string, folder: string, kind: AgentKind) => {
    const id = crypto.randomUUID()
    const { cols, rows } = agentGrid(DEFAULT_SIZE.width, DEFAULT_SIZE.height)
    const failure = await open({ id, name, folder, kind }, cols, rows)
    if (failure) return failure
    addFrame(id)
    setMenu(false)
    setTimeout(() => getTerminal(id).focus(), 100)
    return null
  }

  const end = async (frame: Frame) => {
    if (!(await window.canto.agents.end(frame.agentId))) return 'Não consegui confirmar que ele parou. Tente de novo.'
    setBig(null)
    setInTerminal(false)
    onAgents(list => list.filter(a => a.id !== frame.agentId))
    known.current.delete(frame.agentId)
    const elements = api!.getSceneElements().filter(e => e.id !== frame.elementId)
    api!.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER })
    refreshFrames(elements)
    dropTerminal(frame.agentId)
    return null
  }

  const handleChange: ExcalidrawProps['onChange'] = (elements, state, files) => {
    setTool(state.activeTool.type)
    setEditing(state.editingTextElement !== null)
    const { scrollX, scrollY, zoom } = state
    const version = [getSceneVersion(elements), scrollX, scrollY, zoom.value].join()
    if (version === seen.current) return
    refreshFrames(elements)
    const first = seen.current === null
    seen.current = version
    setView({ scrollX, scrollY, zoom: zoom.value })
    if (!first) onChange(toScene(elements, { ...state, scrollX: scrollX - NOTE_WIDTH / zoom.value }, files))
  }

  // Esc primeiro larga ferramenta, seleção ou texto; só depois fecha o painel.
  const onEscape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !api) return
    const s = api.getAppState()
    const idle = s.activeTool.type === 'selection' && !s.editingTextElement && !Object.keys(s.selectedElementIds).length
    if (!idle) e.preventDefault()
  }

  // Busca e ajuda abririam telas da interface que escondemos.
  const onKeyDownCapture = (e: KeyboardEvent) => {
    onEscape(e)
    // Enter numa peça de agente vai para o terminal, em vez de criar texto dentro do retângulo.
    const selected = api?.getAppState().selectedElementIds ?? {}
    const frame = e.key === 'Enter' && frames.find(f => selected[f.elementId])
    if (frame) {
      e.preventDefault()
      e.stopPropagation()
      getTerminal(frame.agentId).focus()
      return
    }
    const typing = e.target instanceof HTMLTextAreaElement
    const search = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f'
    if (search || (e.key === '?' && !typing)) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const pick = (type: ToolType) => {
    api?.setActiveTool({ type })
    document.querySelector<HTMLElement>('.excalidraw-container')?.focus()
  }

  const away = agents.filter(a => !frames.some(f => f.agentId === a.id))

  const step = GRID * view.zoom
  const grid: CSSProperties = {
    backgroundSize: `${step}px ${step}px`,
    backgroundPosition: `${view.scrollX * view.zoom}px ${view.scrollY * view.zoom}px`
  }

  return (
    <section className="board" aria-label="Desenho">
      <div className="toolbar" role="toolbar" aria-label="Ferramentas">
        {TOOLS.map(t => (
          <button
            key={t.type}
            type="button"
            className={`tool tool-${t.type}`}
            aria-label={t.label}
            title={t.label}
            aria-pressed={tool === t.type}
            onClick={() => pick(t.type)}
          >
            {ICONS[t.type]}
          </button>
        ))}
        <button
          type="button"
          className="tool"
          aria-label="Agente"
          title="Agente"
          aria-expanded={menu}
          onPointerDown={e => menu && e.nativeEvent.stopImmediatePropagation()}
          onClick={() => setMenu(!menu)}
        >
          <AgentIcon />
          {away.some(a => a.state === 'waiting') && <span className="dot dot-waiting" />}
        </button>
      </div>
      {menu && (
        <AgentMenu
          away={away}
          onCreate={create}
          onShow={id => {
            addFrame(id)
            setMenu(false)
          }}
          onClose={() => setMenu(false)}
        />
      )}
      <div className={big ? 'agents has-big' : 'agents'}>
        {frames.map(f => {
          const agent = agents.find(a => a.id === f.agentId)
          if (!agent) return null
          return (
            <AgentCard
              key={agent.id}
              agent={agent}
              box={{
                left: (f.x + view.scrollX) * view.zoom,
                top: (f.y + view.scrollY) * view.zoom,
                width: f.width * view.zoom,
                height: f.height * view.zoom
              }}
              zoom={view.zoom}
              big={big === agent.id}
              onBig={on => setBig(on ? agent.id : null)}
              onEnd={() => end(f)}
              onReopen={(cols, rows) => open(agent, cols, rows)}
              onFocus={setInTerminal}
            />
          )
        })}
      </div>
      {pin}
      <div
        className="canvas"
        style={grid}
        onKeyDownCapture={onKeyDownCapture}
        onDoubleClickCapture={e => {
          const area = e.currentTarget.getBoundingClientRect()
          const x = (e.clientX - area.left) / view.zoom - view.scrollX
          const y = (e.clientY - area.top) / view.zoom - view.scrollY
          if (frames.some(f => x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height)) e.stopPropagation()
        }}
        onContextMenuCapture={e => {
          e.preventDefault()
          e.stopPropagation()
        }}
      >
        <Excalidraw
          excalidrawAPI={setApi}
          initialData={data}
          onChange={handleChange}
          langCode="pt-BR"
          theme="light"
          handleKeyboardGlobally={false}
          viewModeEnabled={false}
          zenModeEnabled={false}
          gridModeEnabled={false}
          UIOptions={UI}
        />
      </div>
    </section>
  )
}

export const Board = memo(BoardView)
