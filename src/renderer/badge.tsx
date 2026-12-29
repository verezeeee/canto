import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { NoteIcon } from './icons'
import './theme.css'

export function Badge() {
  const [count, setCount] = useState(0)
  useEffect(() => window.canto.onCount(setCount), [])
  return (
    <div className="mini" aria-label={`${count} lembretes abertos`}>
      {count > 0 ? count > 99 ? '99+' : count : <NoteIcon />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Badge />)
