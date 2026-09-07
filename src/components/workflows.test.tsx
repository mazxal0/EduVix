import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Workspace } from './Workspace'
import { Inbox } from './Inbox'
import { seedDemo, DemoRepository } from '@/lib/demo'
// jsdom has no layout observer; Radix only needs its lifecycle in these interaction tests.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)
afterEach(cleanup)
describe('tutor interactions', () => {
  it('shows a payment confirmation before modifying a balance', async () => {
    const repo = new DemoRepository()
    const topup = vi.spyOn(repo, 'addCredits')
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Workspace data={seedDemo()} page="students" repository={repo} onNavigate={() => {}} />
      </QueryClientProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Добавить 4 занятий: Анна Смирнова' }))
    expect(topup).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('7')
    await user.click(within(dialog).getByRole('button', { name: 'Оплата получена' }))
    expect(topup).toHaveBeenCalledWith('s1', 4, expect.any(String))
  })
  it('requires a useful revision comment', async () => {
    const review = vi.fn()
    const user = userEvent.setup()
    render(<Inbox data={seedDemo()} onReview={review} busy={false} />)
    await user.click(screen.getByRole('button', { name: 'На доработку' }))
    expect(screen.getByRole('alert').textContent).toContain('исправить')
    expect(review).not.toHaveBeenCalled()
    await user.type(screen.getByRole('textbox', { name: 'Комментарий ученику' }), 'Проверь знаки')
    await user.click(screen.getByRole('button', { name: 'На доработку' }))
    expect(review).toHaveBeenCalledWith({
      id: 'h1',
      status: 'rejected',
      grade: null,
      comment: 'Проверь знаки',
    })
  })
  it('turns and zooms the homework image and switches pages', async () => {
    const user = userEvent.setup()
    render(<Inbox data={seedDemo()} onReview={() => {}} busy={false} />)
    await user.click(screen.getByRole('button', { name: 'Повернуть на 90 градусов' }))
    expect(screen.getByRole('img').style.transform).toContain('90deg')
    await user.click(screen.getByRole('button', { name: 'Увеличить' }))
    expect(screen.getByRole('img').style.transform).toContain('1.25')
    await user.click(screen.getByRole('button', { name: 'Следующее фото' }))
    expect(screen.getByRole('img').getAttribute('src')).toBe('/demo/homework-2.svg')
    expect(screen.getByRole('img').style.transform).toContain('0deg')
  })
})
