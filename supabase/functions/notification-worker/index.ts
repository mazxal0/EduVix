import {
  MockNotificationAdapter,
  NotificationService,
  renderNotification,
  type NotificationPayload,
} from '../../../shared/notifications.ts'
import { TelegramNotificationAdapter } from '../_shared/telegram-adapter.ts'
import { check, database, env, rpc, secretMatches } from '../_shared/runtime.ts'
type Job = {
  id: string
  claim_token: string
  student_id: string
  payload: NotificationPayload
  telegram_user_id: number
  attempts: number
}
export async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  if (
    !(await secretMatches(
      request.headers.get('X-Worker-Secret'),
      env('NOTIFICATION_WORKER_SECRET'),
    ))
  )
    return new Response('Unauthorized', { status: 401 })
  const provider = Deno.env.get('NOTIFICATION_PROVIDER') || 'mock'
  if (!['mock', 'telegram'].includes(provider))
    return new Response('Invalid provider', { status: 500 })
  const notifications = new NotificationService(
    provider === 'telegram' ? new TelegramNotificationAdapter() : new MockNotificationAdapter(),
  )
  const db = database()
  try {
    await rpc(db, 'queue_lesson_reminders')
    const jobs = await rpc<Job[]>(db, 'claim_notifications')
    let sent = 0
    let failed = 0
    await Promise.all(
      jobs.map(async (job) => {
        try {
          if (job.payload.kind === 'lesson_reminder') {
            const { data: lesson, error } = await db
              .from('lessons')
              .select('status,start_time')
              .eq('id', job.payload.lesson_id)
              .maybeSingle()
            check(error)
            if (
              !lesson ||
              lesson.status !== 'scheduled' ||
              new Date(lesson.start_time) <= new Date()
            ) {
              const { error: e } = await db
                .from('notification_outbox')
                .update({ dead_at: new Date().toISOString(), last_error: 'Reminder expired' })
                .eq('id', job.id)
                .eq('claim_token', job.claim_token)
              check(e)
              return
            }
          }
          await notifications.send({
            recipient: job.telegram_user_id,
            ...renderNotification(job.payload),
          })
          const { error } = await db
            .from('notification_outbox')
            .update({ sent_at: new Date().toISOString(), locked_until: null, last_error: null })
            .eq('id', job.id)
            .eq('claim_token', job.claim_token)
          check(error)
          sent++
        } catch {
          failed++
          const { error } = await db
            .from('notification_outbox')
            .update({
              locked_until: null,
              available_at: new Date(
                Date.now() + Math.min(3600, 30 * 2 ** job.attempts) * 1000,
              ).toISOString(),
              dead_at: job.attempts >= 8 ? new Date().toISOString() : null,
              last_error: 'Delivery failed; inspect Edge Function logs and bot configuration',
            })
            .eq('id', job.id)
            .eq('claim_token', job.claim_token)
          check(error)
        }
      }),
    )
    return Response.json({ provider, claimed: jobs.length, sent, failed })
  } catch {
    console.error('Notification worker failed')
    return new Response('Worker failed', { status: 500 })
  }
}
Deno.serve(handler)
