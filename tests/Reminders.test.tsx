// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { Reminders } from '../src/renderer/Reminders'
import type { Reminder } from '../src/shared/types'

afterEach(cleanup)

function setup(list: Reminder[] = []) {
  const onChange = vi.fn()
  const onDraft = vi.fn()
  const onCorner = vi.fn()
  render(<Reminders list={list} onChange={onChange} onDraft={onDraft} inputRef={createRef()} corner="top-left" onCorner={onCorner} />)
  return { onChange, onDraft, onCorner, input: screen.getByPlaceholderText('Novo lembrete') as HTMLInputElement }
}

test('Enter adiciona e esvazia', () => {
  const { input, onChange, onDraft } = setup()
  fireEvent.change(input, { target: { value: 'ligar' } })
  expect(onDraft).toHaveBeenLastCalledWith(true)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onChange.mock.calls[0][0]).toMatchObject([{ text: 'ligar', done: false }])
  expect(input.value).toBe('')
  expect(onDraft).toHaveBeenLastCalledWith(false)
})
test('Enter durante composição de acento não envia', () => {
  const { input, onChange } = setup()
  fireEvent.change(input, { target: { value: 'liga' } })
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
  expect(onChange).not.toHaveBeenCalled()
})
test('Esc com rascunho só esvazia o campo', () => {
  const { input, onDraft } = setup()
  fireEvent.change(input, { target: { value: 'liga' } })
  const esc = createEvent.keyDown(input, { key: 'Escape' })
  fireEvent(input, esc)
  expect(input.value).toBe('')
  expect(esc.defaultPrevented).toBe(true)
  expect(onDraft).toHaveBeenLastCalledWith(false)
})
test('colar várias linhas vira uma', () => {
  const { input } = setup()
  fireEvent.paste(input, { clipboardData: { getData: () => 'a\nb' } })
  expect(input.value).toBe('a b')
})
test('marcar e limpar feitos', () => {
  const { onChange } = setup([{ id: '1', text: 'x', done: false }, { id: '2', text: 'y', done: true }])
  fireEvent.click(screen.getByLabelText('x'))
  expect(onChange.mock.calls[0][0].every((i: Reminder) => i.done)).toBe(true)
  fireEvent.click(screen.getByText('Limpar feitos'))
  expect(onChange.mock.calls[1][0]).toEqual([{ id: '1', text: 'x', done: false }])
})
test('vazio orienta e não oferece limpar', () => {
  setup()
  expect(screen.getByText('Escreva um lembrete e tecle Enter.')).toBeTruthy()
  expect(screen.queryByText('Limpar feitos')).toBeNull()
})
test('clicar em área vazia da nota põe o cursor no campo', () => {
  const { input } = setup([{ id: '1', text: 'x', done: false }])
  fireEvent.click(screen.getByLabelText('x'))
  expect(document.activeElement).not.toBe(input)
  fireEvent.click(screen.getByRole('region', { name: 'Lembretes' }))
  expect(document.activeElement).toBe(input)
})
test('mostra qual agente criou', () => {
  setup([{ id: '1', text: 'x', done: false, by: 'frete' }])
  expect(screen.getByText('por frete')).toBeTruthy()
})
test('seta na alça muda de canto; outra tecla não', () => {
  const { onCorner } = setup()
  const grip = screen.getByRole('button', { name: 'Mover lembretes' })
  fireEvent.keyDown(grip, { key: 'a' })
  fireEvent.keyDown(grip, { key: 'ArrowUp' })
  expect(onCorner).not.toHaveBeenCalled()
  fireEvent.keyDown(grip, { key: 'ArrowRight' })
  expect(onCorner).toHaveBeenCalledWith('top-right')
})
