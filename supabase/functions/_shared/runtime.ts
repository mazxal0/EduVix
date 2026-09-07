import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
export const env = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Missing environment variable: ${name}`)
  return value
}
export const database = () =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
export type DatabaseClient = ReturnType<typeof database>
export async function rpc<T>(
  db: DatabaseClient,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) {
    if (error.code === 'P0001') throw new UserError(error.message)
    throw new Error(`Database operation failed: ${error.code}`)
  }
  return data as T
}
export class UserError extends Error {}
export function check(error: { code?: string; message: string } | null) {
  if (error) throw new Error(`Database operation failed: ${error.code || 'unknown'}`)
}
export async function secretMatches(actual: string | null, expected: string) {
  if (!actual) return false
  const digest = async (v: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))
  const a = await digest(actual),
    b = await digest(expected)
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}
export async function telegram<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(
    `https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/${method}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    },
  )
  const result = await response.json()
  if (!response.ok || !result.ok)
    throw new Error(`Telegram ${method} failed (${response.status}/${result.error_code || 0})`)
  return result.result as T
}
export async function reply(
  chatId: number,
  text: string,
  buttons?: { text: string; data: string }[],
) {
  await telegram('sendMessage', {
    chat_id: chatId,
    text,
    link_preview_options: { is_disabled: true },
    ...(buttons?.length
      ? {
          reply_markup: {
            inline_keyboard: buttons.map((b) => [{ text: b.text, callback_data: b.data }]),
          },
        }
      : {}),
  })
}
