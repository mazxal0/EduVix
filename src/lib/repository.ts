import { createClient } from '@supabase/supabase-js'
import type { Repository, Snapshot, Tutor, Homework } from '@/types'
import { DemoRepository } from './demo'
import { safeVideoUrl } from './format'
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const validUrl = (() => {
  if (!url) return true
  try {
    const parsed = new URL(url)
    return (
      !parsed.username &&
      !parsed.password &&
      (parsed.protocol === 'https:' ||
        (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))
    )
  } catch {
    return false
  }
})()
export const configurationError =
  Boolean(url) !== Boolean(key)
    ? 'Для подключения укажите и адрес Supabase, и публичный ключ.'
    : !validUrl
      ? 'Проверьте адрес Supabase.'
      : null
export const supabase = url && key && !configurationError ? createClient(url, key) : null
export const isDemo = !url && !key
const unwrap = <T>({
  data,
  error,
}: {
  data: T
  error: { message: string } | null
}): NonNullable<T> => {
  if (error) throw new Error(error.message)
  if (data === null) throw new Error('Сервер не вернул данные')
  return data!
}
export class SupabaseRepository implements Repository {
  constructor(private readonly tutorId: string) {}
  private get db() {
    if (!supabase) throw new Error('Supabase не подключён')
    return supabase
  }
  async load(): Promise<Snapshot> {
    // Supabase caps a response at 1,000 rows by default. Page explicitly so
    // revenue and student balances don't silently lose older records.
    const allRows = async <T>(
      fetchPage: (
        from: number,
        to: number,
      ) => PromiseLike<{
        data: T[] | null
        error: { message: string } | null
      }>,
    ): Promise<T[]> => {
      const rows: T[] = []
      for (let offset = 0; ; offset += 500) {
        const batch = unwrap(await fetchPage(offset, offset + 499))
        rows.push(...batch)
        if (batch.length < 500) return rows
      }
    }
    const [tutor, students, lessons, homeworks, payments] = await Promise.all([
      this.db.from('tutors').select('*').eq('id', this.tutorId).single(),
      allRows((from, to) =>
        this.db
          .from('students')
          .select('*')
          .eq('tutor_id', this.tutorId)
          .order('created_at')
          .order('id')
          .range(from, to),
      ),
      allRows((from, to) =>
        this.db
          .from('lessons')
          .select('*')
          .eq('tutor_id', this.tutorId)
          .order('start_time')
          .order('id')
          .range(from, to),
      ),
      allRows((from, to) =>
        this.db
          .from('homeworks')
          .select('*, attachments:homework_attachments(id,storage_url)')
          .eq('tutor_id', this.tutorId)
          .order('created_at')
          .order('id')
          .range(from, to),
      ),
      allRows((from, to) =>
        this.db
          .from('payments')
          .select('*')
          .eq('tutor_id', this.tutorId)
          .order('created_at')
          .order('id')
          .range(from, to),
      ),
    ])
    const hs = homeworks as Homework[]
    await Promise.all(
      hs.map((h) =>
        Promise.all(
          h.attachments.map(async (a) => {
            const result = await this.db.storage
              .from('homework-attachments')
              .createSignedUrl(a.storage_url, 3600)
            // A missing file should not block the schedule or balances.
            a.storage_url = result.error ? '' : result.data.signedUrl
          }),
        ),
      ),
    )
    return {
      tutor: unwrap(tutor) as Tutor,
      students,
      lessons,
      homeworks: hs,
      payments,
    } as Snapshot
  }
  private async rpc(name: string, args: Record<string, unknown>) {
    const { data, error } = await this.db.rpc(name, args)
    if (error) throw new Error(error.message)
    return data
  }
  async addStudent(input: Parameters<Repository['addStudent']>[0]) {
    const { error } = await this.db.from('students').insert({ ...input, tutor_id: this.tutorId })
    if (error) throw new Error(error.message)
  }
  async scheduleLesson(input: Parameters<Repository['scheduleLesson']>[0]) {
    const { error } = await this.db.from('lessons').insert({
      ...input,
      external_video_link: safeVideoUrl(input.external_video_link),
      tutor_id: this.tutorId,
    })
    if (error) throw new Error(error.message)
  }
  async completeLesson(id: string) {
    await this.rpc('complete_lesson', { p_lesson_id: id })
  }
  async cancelLesson(id: string) {
    await this.rpc('cancel_lesson', { p_lesson_id: id })
  }
  async addCredits(id: string, count: number, operationId: string) {
    await this.rpc('add_credits', { p_student_id: id, p_count: count, p_operation_id: operationId })
  }
  async createInvite(id: string) {
    const bot = import.meta.env.VITE_TELEGRAM_BOT_USERNAME?.replace(/^@/, '')
    if (!bot || !/^[A-Za-z0-9_]{5,32}$/.test(bot))
      throw new Error('Укажите имя Telegram-бота в настройках подключения')
    const token = await this.rpc('create_student_invite', { p_student_id: id })
    return `https://t.me/${bot}?start=${token}`
  }
  async reviewHomework(input: Parameters<Repository['reviewHomework']>[0]) {
    await this.rpc('review_homework', {
      p_homework_id: input.id,
      p_status: input.status,
      p_grade: input.grade,
      p_comment: input.comment,
    })
  }
}
export const demoRepository = new DemoRepository()
