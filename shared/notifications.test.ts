import { describe, it, expect } from 'vitest'
import { MockNotificationAdapter, NotificationService, renderNotification } from './notifications'
describe('notification adapters', () => {
  it('uses the tutor time zone in the reminder', () => {
    const n = renderNotification({
      kind: 'lesson_reminder',
      start_time: '2026-09-07T08:30:00Z',
      timezone: 'Europe/Moscow',
      link: 'https://example.com/lesson',
    })
    expect(n.text).toContain('11:30')
    expect(n.text).toContain('https://example.com/lesson')
  })
  it('keeps user text as plain text and supports zero grade', async () => {
    const adapter = new MockNotificationAdapter()
    await new NotificationService(adapter).send({
      recipient: 42,
      ...renderNotification({
        kind: 'homework_reviewed',
        grade: 0,
        comment: '<script> & *текст*',
        status: 'reviewed',
      }),
    })
    expect(adapter.messages[0].text).toContain('Оценка: 0')
    expect(adapter.messages[0].text).toContain('<script> & *текст*')
  })
  it('includes a resubmission action after revision', () =>
    expect(
      renderNotification({ kind: 'homework_reviewed', status: 'rejected', lesson_id: '123' })
        .buttons?.[0].data,
    ).toBe('submit:123'))
})
