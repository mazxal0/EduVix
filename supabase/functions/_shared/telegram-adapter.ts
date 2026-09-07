import type { NotificationAdapter, NotificationMessage } from '../../../shared/notifications.ts'
import { reply } from './runtime.ts'
export class TelegramNotificationAdapter implements NotificationAdapter {
  async send(message: NotificationMessage) {
    await reply(message.recipient, message.text, message.buttons)
  }
}
