import type { ReactNode } from 'react'
import type { ToolType } from './scene'

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    {children}
  </svg>
)

export const ICONS: Record<ToolType, ReactNode> = {
  selection: svg(<path d="M5 3l10.5 6.2-4.7 1.3-2.4 4.4z" />),
  rectangle: svg(<rect x="3" y="5" width="14" height="10" rx="1" />),
  diamond: svg(<path d="M10 2.8 17.2 10 10 17.2 2.8 10z" />),
  ellipse: svg(<ellipse cx="10" cy="10" rx="7.2" ry="5.8" />),
  arrow: svg(<path d="M3.5 16.5 16 4M9.5 4H16v6.5" />),
  freedraw: svg(<path d="M3.5 16.5l1-4L13.8 3.2l3 3L7.5 15.5zM11.8 5.2l3 3" />),
  text: svg(<path d="M4 6V4h12v2M10 4v12.5M7.5 16.5h5" />),
  eraser: svg(<path d="M7.5 16.5 3 12l8.5-8.5L17 9l-7.5 7.5zM7.2 7.8l5.5 5.5M7.5 16.5H17" />)
}

export const PinIcon = () => svg(<path d="M7 3h6M8 3v5l-2.5 3h9L12 8V3M10 11v6" />)
export const GripIcon = () => svg(<path d="M7.5 5v.01M12.5 5v.01M7.5 10v.01M12.5 10v.01M7.5 15v.01M12.5 15v.01" strokeWidth="2.2" />)
export const NoteIcon = () => svg(<path d="M5 7h10M5 11h10M5 15h5" />)
export const AgentIcon = () => svg(<path d="M3 4.5h14v11H3zM6 8l2.5 2L6 12M10.5 12.5H14" />)
export const ExpandIcon = () => svg(<path d="M12 3.5h4.5V8M8 16.5H3.5V12M16.5 3.5l-5 5M3.5 16.5l5-5" />)
export const CloseIcon = () => svg(<path d="M5 5l10 10M15 5L5 15" />)
export const StickyIcon = () => svg(<path d="M3.5 3.5h13v8.5l-4.5 4.5h-8.5zM16.5 12H12v4.5" />)
export const FitIcon = () => svg(<path d="M3.5 7V3.5H7M13 3.5h3.5V7M16.5 13v3.5H13M7 16.5H3.5V13M7.5 8h5v4h-5z" />)
