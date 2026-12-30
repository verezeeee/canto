import { CaptureUpdateAction, convertToExcalidrawElements, Excalidraw, getCommonBounds, getSceneVersion, restore } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from '@excalidraw/excalidraw/types'
import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type MutableRefObject } from 'react'
import type { Agent, AgentKind, NotesRequest } from '../shared/agents'
import type { Activity, Scene } from '../shared/types'
import { AgentCard, agentGrid, DEFAULT_SIZE } from './AgentCard'
import { AgentMenu } from './AgentMenu'
import { Cord } from './Cord'
import { AgentIcon, FitIcon, ICONS, StickyIcon } from './icons'
import { agentFrames, contains, cordEnds, fitView, freeSpot, growTo, keepInView, overlaps, stickiesOf, toScene, TOOLS, type Frame, type Point, type Rect, type Sticky, type ToolType } from './scene'
import { StickyCard, stickyHeight } from './StickyCard'
import { dropTerminal, getTerminal } from './terminals'

const GRID = 20
/** Largura dos lembretes. A rolagem é gravada em relação à área livre à direita deles, onde quer que estejam. */
const NOTE_WIDTH = 264
const INK = '#1D1D1F'
const STICKY = { width: 220, height: 160 }
/** Altura da barra de ferramentas: nota nova não nasce embaixo dela. */
const TOOLBAR_HEIGHT = 64
/** Abaixo disso o terminal vira só um cartão. */
const LEAST_ZOOM = 0.6
const HOVER_MARGIN = 14
const CLICK_SLOP = 4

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

const focusCanvas = () => document.querySelector<HTMLElement>('.excalidraw-container')?.focus({ preventScroll: true })

type Elements = ReturnType<typeof convertToExcalidrawElements>
type Pull = Point & { noteId: string; start: Point; moved: boolean }
/** Falso: o quadro ainda não está pronto. */
export type AddNote = (r: Extract<NotesRequest, { type: 'note' }>) => boolean

function stickyElement(id: string, box: Rect, data: Pick<Sticky, 'text' | 'links' | 'by'>): Elements[number] {
  return convertToExcalidrawElements(
    [
      {
        type: 'rectangle',
        id,
        ...box,
        strokeColor: 'transparent',
        backgroundColor: '#fff7b8', // a peça por cima é quem aparece; a cor faz o clique valer no meio
        fillStyle: 'solid',
        strokeWidth: 1,
        roughness: 0,
        customData: { sticky: true, ...data }
      }
    ],
    { regenerateIds: false }
  )[0]
}

/** Cópia que o Excalidraw reconhece como versão mais nova. */
const revised = (e: Elements[number], change: object) =>
  ({ ...e, ...change, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) }) as Elements[number]

type Props = {
  initial: Scene
  agents: Agent[]
  onAgents(change: (agents: Agent[]) => Agent[]): void
  onChange(scene: Scene): void
  onActivity(a: Pick<Activity, 'dragging' | 'editing'>): void
  pin: ReactNode
  /** Agente ampliado sobre a folha: é ele que recebe o teclado ao abrir. */
  onBig(agentId: string | null): void
  /** O quadro põe aqui como criar a nota pedida por um agente. */
  addNote: MutableRefObject<AddNote | null>
  /** Lado do painel ocupado pelos lembretes. */
  notesSide: 'left' | 'right'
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

function BoardView({ initial, agents, onAgents, onChange, onActivity, pin, onBig, addNote, notesSide }: Props) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null)
  const [data] = useState(() => initialData(initial))
  const [tool, setTool] = useState<string>('selection')
  const [view, setView] = useState(() => ({ ...initial.appState, scrollX: initial.appState.scrollX + NOTE_WIDTH / initial.appState.zoom }))
  const [hasContent, setHasContent] = useState(initial.elements.length > 0)
  const [dragging, setDragging] = useState(false)
  const [editing, setEditing] = useState(false)
  const seen = useRef<string | null>(null)
  const [frames, setFrames] = useState<Frame[]>(() => agentFrames(initial.elements as never, new Set(agents.map(a => a.id))))
  const [stickies, setStickies] = useState<Sticky[]>(() => stickiesOf(initial.elements as never))
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [writing, setWriting] = useState<string | null>(null)
  const [pull, setPull] = useState<Pull | null>(null)
  const pulling = pull !== null
  const isWriting = stickies.some(s => s.id === writing) // apagar a nota aberta não pode prender o painel
  const [inTerminal, setInTerminal] = useState(false)
  const [big, setBig] = useState<string | null>(null)
  useEffect(() => onBig(big), [big, onBig])
  const [menu, setMenu] = useState(false)
  const known = useRef(new Set<string>())
  known.current = new Set(agents.map(a => a.id))

  useEffect(() => onActivity({ dragging, editing: editing || inTerminal || menu || isWriting || pulling }), [dragging, editing, inTerminal, menu, isWriting, pulling, onActivity])

  useEffect(() => {
    const down = () => setDragging(true)
    // Na captura chega também o blur de cada botão; só o da janela encerra o arrasto.
    const up = (e: Event) => (e.type !== 'blur' || e.target === window) && setDragging(false)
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
    setHasContent(elements.some(e => !(e as { isDeleted: boolean }).isDeleted))
    const notes = stickiesOf(elements as never)
    setStickies(old => (JSON.stringify(old) === JSON.stringify(notes) ? old : notes))
  }

  const emit = (elements: readonly unknown[], state: { scrollX: number; scrollY: number; zoom: { value: number } }, files: object) =>
    onChange(toScene(elements as never, { ...state, scrollX: state.scrollX - NOTE_WIDTH / state.zoom.value }, files as never))

  /** Área livre em pixels da tela: sem a coluna dos lembretes e a barra. */
  const freeArea = (): Rect => {
    const s = api!.getAppState()
    const [notes, top, edge] = [NOTE_WIDTH + 36, TOOLBAR_HEIGHT, 16]
    return { x: notesSide === 'left' ? notes : edge, y: top, width: s.width - notes - edge, height: s.height - top - edge }
  }
  /** A mesma área, em coordenadas do quadro. */
  const visible = (): Rect => {
    const { scrollX, scrollY, zoom } = api!.getAppState()
    const { x, y, width, height } = freeArea()
    return { x: x / zoom.value - scrollX, y: y / zoom.value - scrollY, width: width / zoom.value, height: height / zoom.value }
  }
  const bounds = (elements: Parameters<typeof getCommonBounds>[0]): Rect => {
    const [x, y, right, bottom] = getCommonBounds(elements)
    return { x, y, width: right - x, height: bottom - y }
  }
  /** O retângulo que envolve todo o desenho. Nulo: quadro vazio. */
  const content = (): Rect | null => {
    const elements = api!.getSceneElements()
    return elements.length ? bounds(elements) : null
  }
  /** Enquadra o desenho inteiro, sem passar de 100%. */
  const showAll = () => {
    const all = api && content()
    const fit = all && fitView([all], freeArea(), 1, 0)
    if (fit) api.updateScene({ appState: { scrollX: fit.scrollX, scrollY: fit.scrollY, zoom: { value: fit.zoom } } as never })
  }
  /** Última visão aceita. Nula até o quadro ter tamanho. */
  const settled = useRef<{ scrollX: number; scrollY: number; zoom: number } | null>(null)
  /** Impede a rolagem de perder o desenho de vista. Verdadeiro: corrigiu, e o quadro avisará de novo. */
  const heldInView = (state: { scrollX: number; scrollY: number; zoom: { value: number }; width: number }) => {
    if (!api || !state.width) return false
    const old = settled.current
    const now = { scrollX: state.scrollX, scrollY: state.scrollY, zoom: state.zoom.value }
    // Desenhar, mover ou apagar muda o conteúdo, não a visão: o quadro não pode andar sob o cursor.
    if (old && old.scrollX === now.scrollX && old.scrollY === now.scrollY && old.zoom === now.zoom) return false
    settled.current = now
    const all = content()
    if (!all) return false
    if (!old) {
      if (overlaps(all, visible())) return false
      showAll()
      return true
    }
    const fixed = keepInView(all, freeArea(), now, old)
    if (!fixed) return false
    settled.current = { ...now, ...fixed }
    api.updateScene({ appState: fixed as never })
    return true
  }
  const taken = (): Rect[] => api!.getSceneElements().filter(e => e.type !== 'arrow' && e.type !== 'line').map(e => bounds([e]))

  const change = (id: string, edit: (e: Elements[number]) => object): Elements =>
    (api!.getSceneElementsIncludingDeleted() as Elements).map(e => (e.id === id ? revised(e, edit(e)) : e))

  const apply = (elements: Elements, captureUpdate: (typeof CaptureUpdateAction)[keyof typeof CaptureUpdateAction]) => {
    api!.updateScene({ elements: elements as never, captureUpdate })
    refreshFrames(elements)
  }

  /** Nota como estava antes de escrever. */
  const before = useRef<Elements[number] | null>(null)
  /**
   * Faz da escrita um passo do desfazer. Durante a digitação o histórico do Excalidraw não a vê; sem isto, apagar a
   * nota e desfazer a traria sem o texto. Ele só registra a mudança se antes voltar ao estado que conhece.
   */
  const commitText = () => {
    const old = before.current
    before.current = null
    if (!old || !api) return
    const final = api.getSceneElementsIncludingDeleted() as Elements
    api.updateScene({ elements: final.map(e => (e.id === old.id ? old : e)), captureUpdate: CaptureUpdateAction.EVENTUALLY })
    apply(final.map(e => (e.id === old.id ? revised(e, {}) : e)), CaptureUpdateAction.IMMEDIATELY)
  }

  const setText = (note: Sticky, text: string) => {
    before.current ??= (api!.getSceneElementsIncludingDeleted() as Elements).find(e => e.id === note.id) ?? null
    apply(
      change(note.id, e => ({
        customData: { ...e.customData, text },
        ...growTo(e, Math.max(e.height, stickyHeight(text, e.width, note.by)))
      })),
      CaptureUpdateAction.EVENTUALLY
    )
  }

  const setLink = (noteId: string, agentId: string, on: boolean) =>
    apply(
      change(noteId, e => {
        const others = ((e.customData?.links ?? []) as string[]).filter(l => l !== agentId)
        return { customData: { ...e.customData, links: on ? [...others, agentId] : others } }
      }),
      CaptureUpdateAction.IMMEDIATELY
    )

  /** Nota nova do usuário: aparece na área visível, já pronta para escrever. */
  const createSticky = () => {
    if (!api) return
    const view = visible()
    const at = { x: view.x + (view.width - STICKY.width) / 2, y: view.y + (view.height - STICKY.height) / 2 }
    const spot = freeSpot(taken(), STICKY, at, view)
    const id = crypto.randomUUID()
    const added = stickyElement(id, { ...spot, ...STICKY }, { text: '', links: [] })
    const box = { ...spot, ...STICKY }
    const { zoom } = api.getAppState()
    const fits = contains(view, box) && contains(view, { x: box.x + box.width, y: box.y + box.height })
    const near = taken().filter(t => overlaps(t, view))
    const moved = fits ? null : (fitView([...near, box], freeArea(), zoom.value, LEAST_ZOOM) ?? fitView([box], freeArea(), zoom.value, 0))
    api.updateScene({
      elements: [...api.getSceneElementsIncludingDeleted(), added],
      appState: {
        selectedElementIds: { [id]: true },
        ...(moved && { scrollX: moved.scrollX, scrollY: moved.scrollY, zoom: { value: moved.zoom } })
      } as never,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY
    })
    api.setActiveTool({ type: 'selection' })
    setWriting(id)
  }

  addNote.current = ({ id, text, agent }) => {
    if (!api) return false
    const all = api.getSceneElementsIncludingDeleted()
    if (all.some(e => e.id === id)) return true // pedido repetido
    const frame = agentFrames(all as never, known.current).find(f => f.agentId === agent)
    const by = agents.find(a => a.id === agent)?.name ?? 'agente'
    const view = visible()
    const at = frame ? { x: frame.x, y: frame.y + frame.height + 60 } : { x: view.x, y: view.y }
    const size = { width: STICKY.width, height: Math.max(STICKY.height, stickyHeight(text, STICKY.width, by)) }
    const spot = freeSpot(taken(), size, at, view)
    const elements = [...all, stickyElement(id, { ...spot, ...size }, { text, by, links: [agent] })] as Elements
    apply(elements, CaptureUpdateAction.NEVER)
    // Grava já: com o painel fechado, o aviso de mudança do quadro pode demorar.
    emit(elements, api.getAppState(), api.getFiles())
    return true
  }

  /** Agentes que podem receber a corda: terminal comum não tem o que fazer com a nota. */
  const targets = frames.filter(f => agents.find(a => a.id === f.agentId)?.kind === 'claude')
  const distance = ([a, b]: [Point, Point]) => Math.hypot(a.x - b.x, a.y - b.y)
  const nearest = (note: Sticky) =>
    targets.filter(f => !note.links.includes(f.agentId)).sort((a, b) => distance(cordEnds(note, a)) - distance(cordEnds(note, b)))[0]
  const over = pull && targets.find(f => contains(f, pull))

  const toBoard = (e: { clientX: number; clientY: number }): Point => {
    const area = document.querySelector('.canvas')!.getBoundingClientRect()
    return { x: (e.clientX - area.left) / view.zoom - view.scrollX, y: (e.clientY - area.top) / view.zoom - view.scrollY }
  }
  const stickyAt = (p: Point, margin = 0) => stickies.findLast(s => contains(s, p, margin))

  const release = () => {
    const note = pull && stickies.find(s => s.id === pull.noteId)
    // Clique sem puxar liga ao agente mais perto.
    const target = note && (pull.moved ? over : nearest(note))
    if (target) setLink(note.id, target.agentId, true)
    setPull(null)
    focusCanvas() // no botão, Esc fecharia o painel em vez de soltar a nota
  }

  /** Põe a peça no centro da área livre, ao lado da nota. */
  const addFrame = (agentId: string) => {
    if (!api) return
    const s = api.getAppState()
    const { width, height } = DEFAULT_SIZE
    const [rect] = convertToExcalidrawElements([
      {
        type: 'rectangle',
        x: (s.width + (notesSide === 'left' ? NOTE_WIDTH : -NOTE_WIDTH)) / 2 / s.zoom.value - s.scrollX - width / 2,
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
    const elements = (api!.getSceneElementsIncludingDeleted() as Elements).map(e => {
      if (e.id === frame.elementId) return revised(e, { isDeleted: true })
      const links = e.customData?.links as string[] | undefined
      return links?.includes(frame.agentId) ? revised(e, { customData: { ...e.customData, links: links.filter(l => l !== frame.agentId) } }) : e
    })
    api!.updateScene({ elements: elements as never, captureUpdate: CaptureUpdateAction.NEVER })
    refreshFrames(elements)
    dropTerminal(frame.agentId)
    return null
  }

  const handleChange: ExcalidrawProps['onChange'] = (elements, state, files) => {
    setTool(state.activeTool.type)
    setEditing(state.editingTextElement !== null)
    const picked = elements.filter(e => state.selectedElementIds[e.id] && !e.isDeleted)
    setSelected(picked.length === 1 ? picked[0].id : null)
    const { scrollX, scrollY, zoom } = state
    // Terminal girado seria ilegível, e o mouse dentro dele apontaria para a letra errada.
    const crooked = (e: (typeof elements)[number]) => !e.isDeleted && !!e.angle && !!e.customData?.agentId
    if (api && elements.some(crooked)) {
      const upright = elements.map(e => (crooked(e) ? revised(e as Elements[number], { angle: 0 }) : e))
      api.updateScene({ elements: upright as never, captureUpdate: CaptureUpdateAction.NEVER })
      return
    }
    if (heldInView(state)) return
    const version = [getSceneVersion(elements), scrollX, scrollY, zoom.value].join()
    if (version === seen.current) return
    refreshFrames(elements)
    const first = seen.current === null
    seen.current = version
    setView({ scrollX, scrollY, zoom: zoom.value })
    if (!first) emit(elements, state, files)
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
    const selected: Record<string, boolean> = api?.getAppState().selectedElementIds ?? {}
    const frame = e.key === 'Enter' && frames.find(f => selected[f.elementId])
    if (frame) {
      e.preventDefault()
      e.stopPropagation()
      getTerminal(frame.agentId).focus()
      return
    }
    const note = e.key === 'Enter' && stickies.find(s => selected[s.id])
    if (note) {
      e.preventDefault()
      e.stopPropagation()
      setWriting(note.id)
      return
    }
    const typing = e.target instanceof HTMLTextAreaElement
    // O do Excalidraw centralizaria embaixo dos lembretes.
    if (e.code === 'Digit1' && e.shiftKey && !e.ctrlKey && !e.altKey && !typing) {
      e.preventDefault()
      e.stopPropagation()
      showAll()
      return
    }
    const search = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f'
    if (search || (e.key === '?' && !typing)) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const pick = (type: ToolType) => {
    api?.setActiveTool({ type })
    focusCanvas()
  }

  const away = agents.filter(a => !frames.some(f => f.agentId === a.id))

  const onScreen = (r: Rect): Rect => ({
    x: (r.x + view.scrollX) * view.zoom,
    y: (r.y + view.scrollY) * view.zoom,
    width: r.width * view.zoom,
    height: r.height * view.zoom
  })
  const handleNote = !isWriting && stickies.find(s => s.id === (pull?.noteId ?? hovered ?? selected))
  const handleTarget = handleNote && (nearest(handleNote) ?? null)
  const handle = handleNote && handleTarget && onScreen({ ...cordEnds(handleNote, handleTarget)[0], width: 0, height: 0 })
  const pulled = pull?.moved && stickies.find(s => s.id === pull.noteId)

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
        <button type="button" className="tool" aria-label="Nota" title="Nota" onClick={createSticky}>
          <StickyIcon />
        </button>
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
        {stickies.map(note => (
          <StickyCard
            key={note.id}
            note={note}
            box={onScreen(note)}
            zoom={view.zoom}
            editing={writing === note.id}
            onText={text => setText(note, text)}
            onDone={byKey => {
              setWriting(null)
              commitText()
              if (byKey) focusCanvas()
            }}
          />
        ))}
        {frames.map(f => {
          const agent = agents.find(a => a.id === f.agentId)
          if (!agent) return null
          return (
            <AgentCard
              key={agent.id}
              agent={agent}
              notes={stickies.filter(s => s.links.includes(agent.id)).length}
              target={over?.agentId === agent.id}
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
      <svg
        className="cords"
        aria-label="Ligações"
        onWheel={e => document.querySelector('canvas.interactive')?.dispatchEvent(new WheelEvent('wheel', e.nativeEvent))}
      >
        <g transform={`scale(${view.zoom}) translate(${view.scrollX} ${view.scrollY})`}>
          {stickies.flatMap(note =>
            frames
              .filter(f => note.links.includes(f.agentId))
              .map(f => {
                const [from, to] = cordEnds(note, f)
                const agent = agents.find(a => a.id === f.agentId)
                return (
                  <Cord
                    key={note.id + f.agentId}
                    from={from}
                    to={to}
                    active={agent?.state === 'working'}
                    label={`Desligar de ${agent?.name}`}
                    onCut={() => {
                      setLink(note.id, f.agentId, false)
                      focusCanvas()
                    }}
                  />
                )
              })
          )}
          {pulled && <Cord from={cordEnds(pulled, { ...pull!, width: 0, height: 0 })[0]} to={pull!} active />}
        </g>
      </svg>
      {handle && (
        <button
          type="button"
          className="cord-handle"
          aria-label="Ligar a um agente"
          title="Puxe até um agente para ligar"
          style={{ left: handle.x, top: handle.y }}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId)
            const p = toBoard(e)
            setPull({ noteId: handleNote.id, ...p, start: p, moved: false })
          }}
          onPointerMove={e => {
            if (!pull) return
            const p = toBoard(e)
            setPull({ ...pull, ...p, moved: pull.moved || Math.hypot(p.x - pull.start.x, p.y - pull.start.y) * view.zoom > CLICK_SLOP })
          }}
          onPointerUp={release}
          onPointerCancel={() => setPull(null)}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setPull(null)
              focusCanvas()
            }
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            setLink(handleNote.id, handleTarget!.agentId, true)
            focusCanvas()
          }}
        />
      )}
      {pin}
      {hasContent && (
        <button
          type="button"
          className="tool tool-fit"
          aria-label="Ver tudo"
          title="Ver tudo (Shift+1)"
          onClick={() => {
            showAll()
            focusCanvas()
          }}
        >
          <FitIcon />
        </button>
      )}
      <div
        className="canvas"
        style={grid}
        onPointerDownCapture={e => {
          // Texto criado ali ficaria escondido embaixo da nota.
          const note = tool === 'text' && stickyAt(toBoard(e))
          if (!note) return
          e.preventDefault()
          e.stopPropagation()
          api?.setActiveTool({ type: 'selection' })
          setWriting(note.id)
        }}
        onPointerMove={e => !e.buttons && setHovered(stickyAt(toBoard(e), HOVER_MARGIN / view.zoom)?.id ?? null)}
        onKeyDownCapture={onKeyDownCapture}
        onDoubleClickCapture={e => {
          const p = toBoard(e)
          const note = stickyAt(p)
          if (note || frames.some(f => contains(f, p))) e.stopPropagation()
          if (note) setWriting(note.id)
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
