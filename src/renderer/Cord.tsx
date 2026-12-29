import { useEffect, useRef } from 'react'
import type { Point } from './scene'

const STIFFNESS = 170
const DAMPING = 11
const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Ponto que a barriga da corda busca: abaixo do meio, mais fundo quanto mais longa. */
function rest(a: Point, b: Point): Point {
  const sag = Math.min(110, 24 + Math.hypot(b.x - a.x, b.y - a.y) * 0.28)
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + sag }
}

type Props = {
  /** Em coordenadas do quadro: rolar e dar zoom não balança a corda. */
  from: Point
  to: Point
  active: boolean
  label?: string
  onCut?(): void
}

/** Corda tracejada que pende entre duas peças e balança quando uma delas se move. */
export function Cord({ from, to, active, label, onCut }: Props) {
  const group = useRef<SVGGElement>(null)
  const belly = useRef<Point & { vx: number; vy: number }>()
  const ends = useRef({ from, to })
  const frame = useRef(0)
  const last = useRef(0)
  ends.current = { from, to }
  belly.current ??= { ...rest(from, to), vx: 0, vy: 0 }

  const draw = () => {
    const { from: a, to: b } = ends.current
    const c = belly.current!
    for (const p of group.current?.querySelectorAll('path.cord-line') ?? []) p.setAttribute('d', `M${a.x} ${a.y}Q${c.x} ${c.y} ${b.x} ${b.y}`)
    const middle = [(a.x + 2 * c.x + b.x) / 4, (a.y + 2 * c.y + b.y) / 4]
    group.current?.querySelector('.cord-cut')?.setAttribute('transform', `translate(${middle.join(' ')})`)
  }

  useEffect(() => {
    const step = (now: number) => {
      frame.current = 0
      const c = belly.current!
      const goal = rest(ends.current.from, ends.current.to)
      const dt = Math.min(0.032, (now - last.current) / 1000 || 0.016)
      last.current = now
      c.vx += ((goal.x - c.x) * STIFFNESS - c.vx * DAMPING) * dt
      c.vy += ((goal.y - c.y) * STIFFNESS - c.vy * DAMPING) * dt
      c.x += c.vx * dt
      c.y += c.vy * dt
      const still = Math.hypot(goal.x - c.x, goal.y - c.y) < 0.2 && Math.hypot(c.vx, c.vy) < 2
      if (still || calm.matches) Object.assign(c, goal, { vx: 0, vy: 0 })
      else frame.current = requestAnimationFrame(step)
      draw()
    }
    draw()
    if (!frame.current) {
      last.current = performance.now()
      frame.current = requestAnimationFrame(step)
    }
  }, [from.x, from.y, to.x, to.y])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  return (
    <g ref={group} className={active ? 'cord is-active' : 'cord'}>
      {onCut && <path className="cord-line cord-hit" />}
      <path className="cord-line" />
      <circle cx={from.x} cy={from.y} r="5" />
      <circle cx={to.x} cy={to.y} r="5" />
      {onCut && (
        <g
          className="cord-cut"
          role="button"
          tabIndex={0}
          aria-label={label}
          onClick={onCut}
          onKeyDown={e => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            onCut()
          }}
        >
          <title>{label}</title>
          <circle r="11" />
          <path d="M-4 -4L4 4M4 -4L-4 4" />
        </g>
      )}
    </g>
  )
}
