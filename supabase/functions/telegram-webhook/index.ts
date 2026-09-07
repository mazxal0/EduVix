import {
  check,
  database,
  env,
  reply,
  rpc,
  secretMatches,
  telegram,
  UserError,
  type DatabaseClient,
} from '../_shared/runtime.ts'
type Message = {
  message_id: number
  chat: { id: number; type: string }
  from?: { id: number; is_bot?: boolean }
  text?: string
  photo?: { file_id: string; file_size?: number; width: number; height: number }[]
}
type Update = {
  update_id: number
  message?: Message
  callback_query?: {
    id: string
    from: { id: number; is_bot?: boolean }
    data?: string
    message?: Message
  }
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
async function menu(db: DatabaseClient, chatId: number) {
  const { data: students, error } = await db
    .from('students')
    .select('id,name,balance_lessons')
    .eq('telegram_user_id', chatId)
  check(error)
  if (!students?.length)
    return reply(
      chatId,
      'Здравствуйте! Откройте личную ссылку-приглашение от преподавателя, чтобы подключить занятия.',
    )
  const { data: lessons, error: lessonError } = await db
    .from('lessons')
    .select('id,title,start_time,student_id')
    .in(
      'student_id',
      students.map((s) => s.id),
    )
    .eq('status', 'completed')
    .order('start_time', { ascending: false })
    .limit(8)
  check(lessonError)
  const lines = students.map((s) => `${s.name}: ${s.balance_lessons} занятий на балансе.`)
  await reply(
    chatId,
    `${lines.join('\n')}\n\nВыберите занятие для отправки домашней работы. Отправьте до 5 фото и нажмите «Отправить преподавателю».\n/lessons — занятия и задания\n/cancel — выйти из отправки`,
    lessons?.map((l) => ({
      text: `${students.find((s) => s.id === l.student_id)?.name} · ${new Date(l.start_time).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' })} · ${l.title}`.slice(
        0,
        60,
      ),
      data: `submit:${l.id}`,
    })),
  )
}
async function processUpdate(db: DatabaseClient, update: Update, chatId: number) {
  const callback = update.callback_query
  if (callback) {
    // A retried update may outlive Telegram's callback toast. Acknowledgement is optional.
    await telegram('answerCallbackQuery', { callback_query_id: callback.id }).catch(() => {})
    const [command, id] = (callback.data || '').split(':')
    if (!uuidPattern.test(id || ''))
      throw new UserError('Кнопка недоступна. Откройте /lessons заново.')
    if (command === 'submit') {
      const hw = await rpc<string>(db, 'bot_begin_submission', {
        p_lesson_id: id,
        p_telegram_user_id: chatId,
      })
      await reply(
        chatId,
        'Отправьте фотографии работы (не больше 5). Когда все фото загружены, нажмите кнопку ниже. Черновик доступен 24 часа.',
        [{ text: 'Отправить преподавателю', data: `done:${hw}` }],
      )
      return
    }
    if (command === 'done') {
      const count = await rpc<number>(db, 'bot_finish_submission', {
        p_telegram_user_id: chatId,
        p_homework_id: id,
      })
      await reply(chatId, `Домашняя работа отправлена преподавателю! Фото: ${count}.`)
      return
    }
    throw new UserError('Неизвестная кнопка. Откройте /lessons.')
  }
  const message = update.message!
  if (message.text?.startsWith('/start')) {
    const token = message.text.trim().split(/\s+/)[1]
    if (token) {
      const name = await rpc<string>(db, 'bot_bind_student', {
        p_token: token,
        p_telegram_user_id: chatId,
      })
      await reply(
        chatId,
        `Готово, ${name}! Здесь будут напоминания о занятиях и ответы преподавателя.`,
      )
    }
    await menu(db, chatId)
    return
  }
  if (message.text === '/cancel') {
    const { error } = await db.from('bot_sessions').delete().eq('telegram_user_id', chatId)
    check(error)
    await reply(
      chatId,
      'Отправка закрыта. Черновик сохранён: выберите занятие в /lessons, чтобы продолжить.',
    )
    return
  }
  if (message.photo?.length) {
    const { data: session, error } = await db
      .from('bot_sessions')
      .select('homework_id,expires_at')
      .eq('telegram_user_id', chatId)
      .maybeSingle()
    check(error)
    if (!session || new Date(session.expires_at) < new Date())
      throw new UserError('Сначала выберите домашнюю работу в /lessons.')
    const { data: hw, error: hwError } = await db
      .from('homeworks')
      .select('id,tutor_id,status')
      .eq('id', session.homework_id)
      .single()
    check(hwError)
    if (!hw || hw.status !== 'pending')
      throw new UserError('Эта работа уже отправлена. Выберите задание в /lessons.')
    const { data: existing, error: existingError } = await db
      .from('homework_attachments')
      .select('id')
      .eq('telegram_update_id', update.update_id)
      .maybeSingle()
    check(existingError)
    if (!existing) {
      const { count, error: countError } = await db
        .from('homework_attachments')
        .select('id', { count: 'exact', head: true })
        .eq('homework_id', hw.id)
      check(countError)
      if ((count || 0) >= 5)
        throw new UserError('Уже загружено 5 фото. Нажмите «Отправить преподавателю».')
      const photo = message.photo[message.photo.length - 1]
      if (photo.file_size && photo.file_size > 10 * 1024 * 1024)
        throw new UserError('Фото должно быть меньше 10 МБ.')
      const file = await telegram<{ file_path?: string; file_size?: number }>('getFile', {
        file_id: photo.file_id,
      })
      if (
        !file.file_path ||
        !/^[A-Za-z0-9_/.\-]+$/.test(file.file_path) ||
        file.file_path.includes('..') ||
        (file.file_size || 0) > 10 * 1024 * 1024
      )
        throw new UserError('Не удалось получить фотографию до 10 МБ.')
      const response = await fetch(
        `https://api.telegram.org/file/bot${env('TELEGRAM_BOT_TOKEN')}/${file.file_path}`,
        { signal: AbortSignal.timeout(20_000) },
      )
      if (!response.ok) throw new Error('Telegram photo download failed')
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (
        bytes.length > 10 * 1024 * 1024 ||
        bytes[0] !== 0xff ||
        bytes[1] !== 0xd8 ||
        bytes[2] !== 0xff
      )
        throw new UserError('Пришлите фотографию как фото в Telegram, а не как документ.')
      const path = `${hw.tutor_id}/${hw.id}/${update.update_id}.jpg`
      const { error: uploadError } = await db.storage
        .from('homework-attachments')
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: true })
      check(uploadError)
      await rpc(db, 'bot_attach_photo', {
        p_telegram_user_id: chatId,
        p_homework_id: hw.id,
        p_update_id: update.update_id,
        p_storage_path: path,
      })
    }
    const { count, error: countError } = await db
      .from('homework_attachments')
      .select('id', { count: 'exact', head: true })
      .eq('homework_id', hw.id)
    check(countError)
    await reply(chatId, `Фото добавлено: ${count}/5.`, [
      { text: 'Отправить преподавателю', data: `done:${hw.id}` },
    ])
    return
  }
  if (message.text === '/done') {
    const { data: session, error } = await db
      .from('bot_sessions')
      .select('homework_id')
      .eq('telegram_user_id', chatId)
      .maybeSingle()
    check(error)
    if (!session) throw new UserError('Сначала выберите задание в /lessons.')
    await rpc(db, 'bot_finish_submission', {
      p_telegram_user_id: chatId,
      p_homework_id: session.homework_id,
    })
    await reply(chatId, 'Домашняя работа отправлена преподавателю!')
    return
  }
  await menu(db, chatId)
}
export async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  if (
    !(await secretMatches(
      request.headers.get('X-Telegram-Bot-Api-Secret-Token'),
      env('TELEGRAM_WEBHOOK_SECRET'),
    ))
  )
    return new Response('Unauthorized', { status: 401 })
  if (Number(request.headers.get('content-length') || 0) > 1_000_000)
    return new Response('Too large', { status: 413 })
  let update: Update
  try {
    const raw = await request.text()
    if (raw.length > 1_000_000) return new Response('Too large', { status: 413 })
    update = JSON.parse(raw)
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }
  if (!Number.isSafeInteger(update.update_id))
    return new Response('Invalid update', { status: 400 })
  const message = update.callback_query?.message || update.message
  const from = update.callback_query?.from || update.message?.from
  if (
    !message ||
    !from ||
    from.is_bot ||
    message.chat.type !== 'private' ||
    message.chat.id !== from.id ||
    !Number.isSafeInteger(from.id)
  )
    return new Response('ok')
  const db = database()
  let claimed = false
  try {
    claimed = await rpc<boolean>(db, 'claim_telegram_update', { p_update_id: update.update_id })
    if (!claimed) return new Response('ok')
    try {
      await processUpdate(db, update, from.id)
    } catch (e) {
      if (e instanceof UserError) await reply(from.id, e.message)
      else throw e
    }
    const { error } = await db
      .from('telegram_updates')
      .update({ completed_at: new Date().toISOString() })
      .eq('update_id', update.update_id)
    check(error)
    return new Response('ok')
  } catch {
    if (claimed)
      await db
        .from('telegram_updates')
        .update({ locked_until: new Date(0).toISOString() })
        .eq('update_id', update.update_id)
    console.error('Telegram update failed', { update_id: update.update_id })
    return new Response('Retry later', { status: 503 })
  }
}
Deno.serve(handler)
