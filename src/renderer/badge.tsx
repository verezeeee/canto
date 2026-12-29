import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './theme.css'

export function Badge() {
  const [count, setCount] = useState(0)
  useEffect(() => window.canto.onCount(setCount), [])
  return (
    <div className="fold" aria-label={`${count} lembretes abertos`}>
      {count > 0 && <span>{count > 99 ? '99+' : count}</span>}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Badge />)
