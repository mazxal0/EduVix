export type NotificationMessage = {
  recipient: number
  text: string
  buttons?: { text: string; data: string }[]
}
export interface NotificationAdapter {
  send(message: NotificationMessage): Promise<void>
}
export class MockNotificationAdapter implements NotificationAdapter {
  readonly messages: NotificationMessage[] = []
  async send(message: NotificationMessage) {
    this.messages.push(message)
  }
}
export class NotificationService {
  constructor(private readonly adapter: NotificationAdapter) {}
  async send(message: NotificationMessage) {
    await this.adapter.send(message)
  }
}
export type NotificationPayload = {
  kind: 'lesson_reminder' | 'homework_reviewed' | 'lesson_completed'
  start_time?: string
  timezone?: string
  link?: string
  grade?: number | null
  comment?: string
  status?: string
  balance?: number
  lesson_id?: string
}
export function renderNotification(
  payload: NotificationPayload,
): Omit<NotificationMessage, 'recipient'> {
  if (payload.kind === 'lesson_reminder')
    return {
      text: `Занятие сегодня в ${new Intl.DateTimeFormat('ru-RU', { timeZone: payload.timezone || 'Europe/Moscow', hour: '2-digit', minute: '2-digit' }).format(new Date(payload.start_time!))}. ${payload.link ? `Ссылка: ${payload.link}` : 'Ссылку пришлёт преподаватель.'}`,
    }
  if (payload.kind === 'homework_reviewed')
    return {
      text: `${payload.status === 'rejected' ? 'Домашняя работа возвращена на доработку.' : 'Домашняя работа проверена.'}\nОценка: ${payload.grade ?? 'без оценки'}.\nКомментарий: ${payload.comment || 'Без комментария'}`,
      buttons:
        payload.status === 'rejected' && payload.lesson_id
          ? [{ text: 'Отправить исправления', data: `submit:${payload.lesson_id}` }]
          : undefined,
    }
  return {
    text: `Занятие завершено. Остаток занятий: ${payload.balance}.`,
    buttons: payload.lesson_id
      ? [{ text: 'Отправить домашнюю работу', data: `submit:${payload.lesson_id}` }]
      : undefined,
  }
}
