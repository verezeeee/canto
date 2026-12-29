import type { Reminder } from './types'

export function add(list: Reminder[], text: string, id: string): Reminder[] {
  const line = text.replace(/\s+/g, ' ').trim()
  return line ? [{ id, text: line, done: false }, ...list] : list
}

/** Quem muda de estado vai para a fronteira entre abertos e feitos. */
export function toggle(list: Reminder[], id: string): Reminder[] {
  const item = list.find(r => r.id === id)
  if (!item) return list
  const rest = list.filter(r => r.id !== id)
  return [...rest.filter(r => !r.done), { ...item, done: !item.done }, ...rest.filter(r => r.done)]
}

export const clearDone = (list: Reminder[]): Reminder[] => list.filter(r => !r.done)
export const openCount = (list: Reminder[]): number => list.filter(r => !r.done).length
