import { Terminal } from '@xterm/xterm'
import type { Cell } from './scene'

const FONT = "'Cascadia Mono', 'MesloLGS NF', 'CaskaydiaCove NF', Consolas, monospace"
const THEME = {
  background: '#ffffff', foreground: '#1d1d1f', cursor: '#2563eb', cursorAccent: '#ffffff',
  selectionBackground: '#cfdffc',
  black: '#1d1d1f', red: '#b42318', green: '#2f7a26', yellow: '#8a6100', blue: '#2563eb', magenta: '#8a3ea8', cyan: '#0b7285', white: '#6e6e73',
  brightBlack: '#6e6e73', brightRed: '#c4320a', brightGreen: '#3b8f31', brightYellow: '#9a6c00', brightBlue: '#3b76f0', brightMagenta: '#9d52ba', brightCyan: '#13829a', brightWhite: '#3a3a3c'
}

/** Um terminal por agente, fora do React: guarda a tela mesmo com a peça fora do quadro. */
const terminals = new Map<string, Terminal>()

function copyFromTmux(data: string): boolean {
  const body = data.slice(data.indexOf(';') + 1)
  if (!body || body === '?') return true
  try {
    const bytes = Uint8Array.from(atob(body), c => c.charCodeAt(0))
    void navigator.clipboard.writeText(new TextDecoder().decode(bytes))
  } catch {
    // conteúdo ilegível: nada a copiar
  }
  return true
}

export function getTerminal(id: string): Terminal {
  const existing = terminals.get(id)
  if (existing) return existing
  // Contraste mínimo: o Claude com tema escuro escreve quase branco, ilegível no fundo claro.
  const term = new Terminal({ fontFamily: FONT, fontSize: 13, theme: THEME, minimumContrastRatio: 4.5, scrollback: 0, cursorBlink: false })
  term.onData(data => window.canto.agents.write(id, data))
  term.onBinary(data => window.canto.agents.write(id, data))
  term.parser.registerOscHandler(52, copyFromTmux)
  term.attachCustomKeyEventHandler(e => {
    const key = e.key.toLowerCase()
    if (e.ctrlKey && !e.altKey && !e.shiftKey && key === 'c' && term.hasSelection()) {
      if (e.type === 'keydown') {
        void navigator.clipboard.writeText(term.getSelection())
        term.clearSelection()
      }
      return false
    }
    // O navegador cola; o xterm recebe a colagem protegida.
    if (e.ctrlKey && !e.altKey && key === 'v') return false
    if (e.key === 'Enter' && e.shiftKey) {
      if (e.type === 'keydown') window.canto.agents.write(id, '\x1b\r')
      e.preventDefault()
      return false
    }
    return true
  })
  terminals.set(id, term)
  return term
}

export function dropTerminal(id: string): void {
  terminals.get(id)?.dispose()
  terminals.delete(id)
}

let cell: Cell | null = null
export function measureCell(): Cell {
  if (cell) return cell
  const probe = document.createElement('span')
  probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:100px ${FONT}`
  probe.textContent = 'W'.repeat(10)
  document.body.append(probe)
  const r = probe.getBoundingClientRect()
  probe.remove()
  cell = { width: r.width / 1000, height: r.height / 100 }
  return cell
}

window.canto.agents.onData((id, data) => getTerminal(id).write(data))
