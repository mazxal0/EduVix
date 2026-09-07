import { describe, it, expect } from 'vitest'
import { DemoRepository } from './demo'
import { dateKey, safeVideoUrl } from './format'
describe('demo business flows', () => {
  it('completes a lesson only once and does not inflate revenue', async () => {
    const repo = new DemoRepository()
    const before = await repo.load()
    await Promise.all([repo.completeLesson('l2'), repo.completeLesson('l2')])
    const after = await repo.load()
    expect(after.students.find((s) => s.id === 's2')?.balance_lessons).toBe(-1)
    expect(after.payments).toEqual(before.payments)
    expect(repo.adapter.messages).toHaveLength(1)
  })
  it('records an idempotent payment at the current price', async () => {
    const repo = new DemoRepository()
    await repo.addCredits('s1', 4, 'payment-1')
    await repo.addCredits('s1', 4, 'payment-1')
    const state = await repo.load()
    expect(state.students[0].balance_lessons).toBe(8)
    expect(state.payments.at(-1)?.amount).toBe(7200)
  })
  it('rejects completion of cancelled lessons', async () => {
    const repo = new DemoRepository()
    await repo.cancelLesson('l2')
    await expect(repo.completeLesson('l2')).rejects.toThrow('отменено')
    expect((await repo.load()).students[1].balance_lessons).toBe(0)
  })
  it('requires feedback for revision and sends a notification', async () => {
    const repo = new DemoRepository()
    await expect(
      repo.reviewHomework({ id: 'h1', status: 'rejected', grade: null, comment: '' }),
    ).rejects.toThrow('комментарий')
    await repo.reviewHomework({
      id: 'h1',
      status: 'rejected',
      grade: null,
      comment: 'Проверь второй пример',
    })
    expect(repo.adapter.messages[0].text).toContain('Проверь второй пример')
    expect((await repo.load()).homeworks[0].status).toBe('rejected')
  })
  it('prevents a second review', async () => {
    const repo = new DemoRepository()
    await repo.reviewHomework({ id: 'h1', status: 'reviewed', grade: 5, comment: '' })
    await expect(
      repo.reviewHomework({ id: 'h1', status: 'reviewed', grade: 4, comment: '' }),
    ).rejects.toThrow('уже проверена')
  })
})
describe('boundary validation', () => {
  it('uses tutor time zone at midnight', () =>
    expect(dateKey('2026-09-06T22:30:00Z', 'Europe/Moscow')).toBe('2026-09-07'))
  it.each(['javascript:alert(1)', 'data:text/html,hello', 'https://user:pass@example.com'])(
    'rejects unsafe lesson URL %s',
    (url) => expect(() => safeVideoUrl(url)).toThrow(),
  )
  it('accepts external HTTPS links and empty links', () => {
    expect(safeVideoUrl('https://example.com/lesson')).toBe('https://example.com/lesson')
    expect(safeVideoUrl('')).toBe('')
  })
})
