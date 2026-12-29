import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { BadgeInfo } from '../shared/types'
import { NoteIcon } from './icons'
import './theme.css'

const ALERT = { waiting: 'um agente espera você', done: 'um agente terminou' }

export function Badge() {
  const [{ count, alert }, setInfo] = useState<BadgeInfo>({ count: 0, alert: null })
  useEffect(() => window.canto.onBadge(setInfo), [])
  return (
    <div className="mini" aria-label={[`${count} lembretes abertos`, alert && ALERT[alert]].filter(Boolean).join(', ')}>
      {count > 0 ? count > 99 ? '99+' : count : <NoteIcon />}
      {alert && <span className={`dot dot-${alert}`} />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Badge />)
