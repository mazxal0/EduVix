// Run only after deploying the webhook and configuring the server secrets.
const required = (name) => {
  const value = process.env[name]
  if (!value) throw new Error(`Set ${name} in the server .env file`)
  return value
}
const origin = process.env.SUPABASE_URL || required('VITE_SUPABASE_URL')
const token = required('TELEGRAM_BOT_TOKEN'),
  secret = required('TELEGRAM_WEBHOOK_SECRET')
if (!/^https:\/\//.test(origin)) throw new Error('A public HTTPS Supabase URL is required')
if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret))
  throw new Error('Webhook secret must be 32–256 letters, numbers, underscores or hyphens')
async function call(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const result = await r.json()
  if (!r.ok || !result.ok)
    throw new Error(`Telegram ${method} failed: ${result.error_code || r.status}`)
}
await call('setWebhook', {
  url: new URL('/functions/v1/telegram-webhook', origin).href,
  secret_token: secret,
  max_connections: 1,
  allowed_updates: ['message', 'callback_query'],
})
await call('setMyCommands', {
  commands: [
    { command: 'start', description: 'Подключиться и открыть задания' },
    { command: 'lessons', description: 'Занятия и домашние работы' },
    { command: 'done', description: 'Отправить загруженные фото' },
    { command: 'cancel', description: 'Закрыть отправку' },
  ],
})
console.log('Webhook и команды EduVix настроены. Секреты не выводятся.')
