import type { Repository, Snapshot, ReviewInput } from '@/types'
import { dateKey, safeVideoUrl } from './format'
import {
  MockNotificationAdapter,
  NotificationService,
  renderNotification,
} from '../../shared/notifications'
export function seedDemo(): Snapshot {
  const today = dateKey(new Date())
  const at = (hour: string) => new Date(`${today}T${hour}:00+03:00`).toISOString()
  const stamp = at('08:00')
  const students = [
    ['Анна Смирнова', 'Математика · 9 класс', 4, 1800, 1001],
    ['Михаил Волков', 'Математика · ЕГЭ', 0, 2200, 1002],
    ['София Кузнецова', 'Алгебра · 8 класс', 3, 1800, 1003],
    ['Артём Соколов', 'Математика · ОГЭ', 1, 2000, 1004],
    ['Полина Морозова', 'Математика · ЕГЭ', -1, 2200, null],
    ['Даниил Лебедев', 'Геометрия · 9 класс', 8, 1800, 1006],
  ].map(([name, subject, balance, price, tg], i) => ({
    id: `s${i + 1}`,
    tutor_id: 'demo',
    name: String(name),
    subject: String(subject),
    phone: '',
    telegram_user_id: tg as number | null,
    balance_lessons: Number(balance),
    lesson_price: Number(price),
    created_at: stamp,
  }))
  const lessons = [
    ['s1', '10:00', 'Квадратные уравнения', 'completed'],
    ['s2', '11:30', 'Производные и их применение', 'scheduled'],
    ['s3', '14:00', 'Системы уравнений', 'scheduled'],
    ['s4', '16:00', 'Подготовка к ОГЭ · Задания 20–22', 'scheduled'],
    ['s5', '17:30', 'Планиметрия. Окружность', 'scheduled'],
  ].map(([student_id, hour, title, status], i) => ({
    id: `l${i + 1}`,
    tutor_id: 'demo',
    student_id,
    title,
    start_time: at(hour),
    duration_minutes: 60,
    external_video_link: 'https://telemost.yandex.ru/',
    status: status as 'scheduled' | 'completed',
  }))
  return {
    tutor: {
      id: 'demo',
      name: 'Александра',
      email: 'Демонстрационный кабинет',
      timezone: 'Europe/Moscow',
    },
    students,
    lessons,
    homeworks: ['s1', 's2', 's3'].map((student_id, i) => ({
      id: `h${i + 1}`,
      tutor_id: 'demo',
      student_id,
      lesson_id: `l${i + 1}`,
      status: 'submitted',
      grade: null,
      teacher_comment: '',
      created_at: at(`0${7 + i}:15`),
      attachments: [
        { id: `a${i}`, storage_url: '/demo/homework-1.svg' },
        { id: `b${i}`, storage_url: '/demo/homework-2.svg' },
      ],
    })),
    payments: [
      {
        id: 'p1',
        tutor_id: 'demo',
        student_id: 's1',
        amount: 14400,
        lesson_count: 8,
        created_at: stamp,
      },
      {
        id: 'p2',
        tutor_id: 'demo',
        student_id: 's2',
        amount: 17600,
        lesson_count: 8,
        created_at: stamp,
      },
      {
        id: 'p3',
        tutor_id: 'demo',
        student_id: 's6',
        amount: 14400,
        lesson_count: 8,
        created_at: stamp,
      },
    ],
  }
}
export class DemoRepository implements Repository {
  private data: Snapshot
  private operations = new Map<string, { id: string; count: number }>()
  readonly adapter = new MockNotificationAdapter()
  private notifications = new NotificationService(this.adapter)
  constructor(seed = seedDemo()) {
    this.data = structuredClone(seed)
  }
  async load() {
    return structuredClone(this.data)
  }
  async addStudent(input: Parameters<Repository['addStudent']>[0]) {
    if (input.name.trim().length < 2) throw new Error('Укажите имя ученика (минимум 2 символа)')
    if (!Number.isFinite(input.lesson_price) || input.lesson_price < 0)
      throw new Error('Укажите корректную цену занятия')
    this.data.students.push({
      ...input,
      id: crypto.randomUUID(),
      tutor_id: 'demo',
      telegram_user_id: null,
      balance_lessons: 0,
      created_at: new Date().toISOString(),
    })
  }
  async scheduleLesson(input: Parameters<Repository['scheduleLesson']>[0]) {
    safeVideoUrl(input.external_video_link)
    if (!input.title.trim() || !Number.isFinite(new Date(input.start_time).getTime()))
      throw new Error('Укажите тему и дату занятия')
    if (!this.data.students.some((s) => s.id === input.student_id))
      throw new Error('Ученик не найден')
    this.data.lessons.push({
      ...input,
      id: crypto.randomUUID(),
      tutor_id: 'demo',
      status: 'scheduled',
    })
  }
  async completeLesson(id: string) {
    const l = this.data.lessons.find((l) => l.id === id)
    if (!l) throw new Error('Занятие не найдено')
    if (l.status === 'completed') return
    if (l.status !== 'scheduled') throw new Error('Занятие отменено')
    l.status = 'completed'
    const s = this.data.students.find((s) => s.id === l.student_id)!
    s.balance_lessons--
    if (s.telegram_user_id)
      await this.notifications.send({
        recipient: s.telegram_user_id,
        ...renderNotification({
          kind: 'lesson_completed',
          balance: s.balance_lessons,
          lesson_id: id,
        }),
      })
  }
  async cancelLesson(id: string) {
    const l = this.data.lessons.find((l) => l.id === id)
    if (!l || l.status !== 'scheduled') throw new Error('Нельзя отменить это занятие')
    l.status = 'cancelled'
  }
  async addCredits(id: string, count: number, operationId: string) {
    if (![1, 4, 8].includes(count)) throw new Error('Недопустимое число занятий')
    const existing = this.operations.get(operationId)
    if (existing) {
      if (existing.id !== id || existing.count !== count)
        throw new Error('Идентификатор оплаты уже использован')
      return
    }
    const s = this.data.students.find((s) => s.id === id)
    if (!s) throw new Error('Ученик не найден')
    this.operations.set(operationId, { id, count })
    s.balance_lessons += count
    this.data.payments.push({
      id: crypto.randomUUID(),
      tutor_id: 'demo',
      student_id: id,
      lesson_count: count,
      amount: count * s.lesson_price,
      created_at: new Date().toISOString(),
    })
  }
  async createInvite(_id: string) {
    return `https://t.me/EduVixBot?start=${crypto.randomUUID().replaceAll('-', '')}`
  }
  async reviewHomework(input: ReviewInput) {
    const h = this.data.homeworks.find((h) => h.id === input.id)
    if (!h || h.status !== 'submitted') throw new Error('Работа уже проверена')
    if (
      input.grade !== null &&
      (!Number.isFinite(input.grade) || input.grade < 0 || input.grade > 100)
    )
      throw new Error('Оценка: от 0 до 100')
    if (input.status === 'rejected' && !input.comment.trim())
      throw new Error('Добавьте комментарий для доработки')
    h.status = input.status
    h.grade = input.grade
    h.teacher_comment = input.comment
    const s = this.data.students.find((s) => s.id === h.student_id)!
    if (s.telegram_user_id)
      await this.notifications.send({
        recipient: s.telegram_user_id,
        ...renderNotification({
          kind: 'homework_reviewed',
          grade: input.grade,
          comment: input.comment,
          status: input.status,
          lesson_id: h.lesson_id,
        }),
      })
  }
}
