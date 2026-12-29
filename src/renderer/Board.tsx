import { Excalidraw, getSceneVersion, restore } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from '@excalidraw/excalidraw/types'
import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { Activity, Scene } from '../shared/types'
import { ICONS } from './icons'
import { toScene, TOOLS, type ToolType } from './scene'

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
  onChange(scene: Scene): void
  onActivity(a: Pick<Activity, 'dragging' | 'editing'>): void
  pin: ReactNode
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

function BoardView({ initial, onChange, onActivity, pin }: Props) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null)
  const [data] = useState(() => initialData(initial))
  const [tool, setTool] = useState<string>('selection')
  const [view, setView] = useState(() => ({ ...initial.appState, scrollX: initial.appState.scrollX + NOTE_WIDTH / initial.appState.zoom }))
  const [dragging, setDragging] = useState(false)
  const [editing, setEditing] = useState(false)
  const seen = useRef<string | null>(null)

  useEffect(() => onActivity({ dragging, editing }), [dragging, editing, onActivity])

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

  const handleChange: ExcalidrawProps['onChange'] = (elements, state, files) => {
    setTool(state.activeTool.type)
    setEditing(state.editingTextElement !== null)
    const { scrollX, scrollY, zoom } = state
    const version = [getSceneVersion(elements), scrollX, scrollY, zoom.value].join()
    if (version === seen.current) return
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
      </div>
      {pin}
      <div
        className="canvas"
        style={grid}
        onKeyDownCapture={onKeyDownCapture}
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
