import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import type { Lesson, Repository, Snapshot, Student } from '@/types'
import { Today } from './Today'
import { Students } from './Students'
import { Inbox } from './Inbox'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { Balance } from './common'
import { dateKey, money, pluralLessons, safeVideoUrl } from '@/lib/format'
import { isDemo } from '@/lib/repository'
type Modal =
  | { kind: 'student' }
  | { kind: 'lesson' }
  | { kind: 'complete' | 'cancel'; lesson: Lesson }
  | { kind: 'credits'; student: Student; count: number; operationId: string }
  | { kind: 'invite'; student: Student; url: string }
  | null
export function Workspace({
  data,
  page,
  repository,
  onNavigate,
}: {
  data: Snapshot
  page: 'today' | 'inbox' | 'students'
  repository: Repository
  onNavigate: (page: 'today' | 'inbox' | 'students') => void
}) {
  const [day, setDay] = useState(dateKey(new Date(), data.tutor.timezone))
  const [modal, setModal] = useState<Modal>(null)
  const [formError, setFormError] = useState('')
  const query = useQueryClient()
  const mutation = useMutation({
    mutationFn: async ({ run }: { run: () => Promise<void>; message: string }) => run(),
    onSuccess: async (_, vars) => {
      setModal(null)
      await query.invalidateQueries({ queryKey: ['workspace'] })
      toast.success(vars.message)
    },
    onError: (error) => {
      setFormError(error.message)
      toast.error(error.message)
    },
  })
  const run = (fn: () => Promise<void>, message: string) => {
    setFormError('')
    mutation.mutate({ run: fn, message })
  }
  const open = (next: Modal) => {
    setFormError('')
    setModal(next)
  }
  const invite = async (student: Student) => {
    try {
      const url = await repository.createInvite(student.id)
      open({ kind: 'invite', student, url })
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  return (
    <>
      {page === 'today' ? (
        <Today
          data={data}
          selectedDay={day}
          onDay={setDay}
          onNavigate={onNavigate}
          onSchedule={() => open(data.students.length ? { kind: 'lesson' } : { kind: 'student' })}
          onComplete={(lesson) => open({ kind: 'complete', lesson })}
          onCancel={(lesson) => open({ kind: 'cancel', lesson })}
        />
      ) : page === 'students' ? (
        <Students
          data={data}
          onAdd={() => open({ kind: 'student' })}
          onCredits={(student, count) =>
            open({ kind: 'credits', student, count, operationId: crypto.randomUUID() })
          }
          onInvite={invite}
        />
      ) : (
        <Inbox
          data={data}
          busy={mutation.isPending}
          onReview={(input) =>
            run(
              () => repository.reviewHomework(input),
              isDemo
                ? 'Демо: проверка сохранена, сообщение ученику не отправляется'
                : 'Проверка сохранена · Уведомление в очереди отправки',
            )
          }
        />
      )}
      <Dialog
        open={modal !== null}
        onOpenChange={(value) => {
          if (!value && !mutation.isPending) setModal(null)
        }}
        title={
          modal?.kind === 'student'
            ? 'Новый ученик'
            : modal?.kind === 'lesson'
              ? 'Новое занятие'
              : modal?.kind === 'complete'
                ? 'Завершить занятие?'
                : modal?.kind === 'cancel'
                  ? 'Отменить занятие?'
                  : modal?.kind === 'credits'
                    ? 'Добавить оплату'
                    : 'Приглашение в Telegram'
        }
        description={
          modal?.kind === 'student'
            ? 'После добавления можно пополнить баланс и отправить приглашение.'
            : modal?.kind === 'lesson'
              ? 'Ученик получит напоминание за 2 часа до начала.'
              : modal?.kind === 'complete'
                ? 'С баланса ученика спишется одно занятие.'
                : modal?.kind === 'cancel'
                  ? 'Баланс ученика останется прежним.'
                  : modal?.kind === 'credits'
                    ? 'Подтвердите, что получили оплату от ученика.'
                    : isDemo
                      ? 'Это пример ссылки. В демо-режиме она не подключает настоящий Telegram.'
                      : 'Одноразовая ссылка действует 7 дней. Передайте её ученику лично.'
        }
      >
        {modal?.kind === 'student' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              run(
                () =>
                  repository.addStudent({
                    name: String(f.get('name')).trim(),
                    subject: String(f.get('subject')).trim(),
                    phone: String(f.get('phone')).trim(),
                    lesson_price: Number(f.get('price')),
                  }),
                'Ученик добавлен',
              )
            }}
          >
            <label>
              Имя и фамилия
              <input
                name="name"
                required
                maxLength={100}
                minLength={2}
                placeholder="Анна Смирнова"
              />
            </label>
            <label>
              Предмет и класс
              <input name="subject" maxLength={120} placeholder="Математика · 9 класс" />
            </label>
            <div className="form-grid">
              <label>
                Телефон
                <input name="phone" type="tel" maxLength={30} placeholder="+7 999 000-00-00" />
              </label>
              <label>
                Цена занятия, ₽
                <input
                  name="price"
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  required
                  defaultValue="1800"
                />
              </label>
            </div>
            {formError && (
              <p role="alert" className="inline-error">
                {formError}
              </p>
            )}
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Добавляем…' : 'Добавить ученика'}
            </Button>
          </form>
        )}
        {modal?.kind === 'lesson' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              try {
                const date = new Date(String(f.get('date')))
                if (!Number.isFinite(date.getTime())) throw new Error('Укажите дату занятия')
                const video = safeVideoUrl(String(f.get('link')))
                run(
                  () =>
                    repository.scheduleLesson({
                      student_id: String(f.get('student')),
                      title: String(f.get('title')).trim(),
                      start_time: date.toISOString(),
                      duration_minutes: Number(f.get('duration')),
                      external_video_link: video,
                    }),
                  'Занятие запланировано',
                )
              } catch (e) {
                setFormError((e as Error).message)
              }
            }}
          >
            <label>
              Ученик
              <select name="student" required>
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Тема занятия
              <input name="title" required maxLength={200} placeholder="Квадратные уравнения" />
            </label>
            <div className="form-grid">
              <label>
                Дата и время
                <input name="date" type="datetime-local" required defaultValue={`${day}T18:00`} />
              </label>
              <label>
                Длительность
                <select name="duration" defaultValue="60">
                  {[30, 45, 60, 90, 120].map((n) => (
                    <option key={n} value={n}>
                      {n} мин.
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="small muted">
              Время вводится в часовом поясе устройства:{' '}
              {Intl.DateTimeFormat().resolvedOptions().timeZone}.
            </p>
            <label>
              Ссылка на видеозвонок
              <input
                name="link"
                type="url"
                maxLength={2000}
                placeholder="https://telemost.yandex.ru/j/…"
              />
            </label>
            {formError && (
              <p role="alert" className="inline-error">
                {formError}
              </p>
            )}
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Сохраняем…' : 'Запланировать'}
            </Button>
          </form>
        )}
        {(modal?.kind === 'complete' || modal?.kind === 'cancel') && (
          <>
            <div className="dialog-summary">
              <span>{data.students.find((s) => s.id === modal.lesson.student_id)?.name}</span>
              {modal.kind === 'complete' && (
                <Balance
                  value={
                    (data.students.find((s) => s.id === modal.lesson.student_id)?.balance_lessons ||
                      0) - 1
                  }
                />
              )}
            </div>
            <p className="action-details">
              {modal.lesson.title}
              {modal.kind === 'complete' && ' · Повторное списание за это занятие невозможно.'}
            </p>
            {formError && (
              <p role="alert" className="inline-error">
                {formError}
              </p>
            )}
            <div className="dialog-actions">
              <Button
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => setModal(null)}
              >
                Назад
              </Button>
              <Button
                disabled={mutation.isPending}
                onClick={() =>
                  run(
                    () =>
                      modal.kind === 'complete'
                        ? repository.completeLesson(modal.lesson.id)
                        : repository.cancelLesson(modal.lesson.id),
                    modal.kind === 'complete'
                      ? 'Занятие завершено · Списано 1 занятие'
                      : 'Занятие отменено',
                  )
                }
              >
                {mutation.isPending
                  ? 'Сохраняем…'
                  : modal.kind === 'complete'
                    ? 'Завершить и списать'
                    : 'Отменить занятие'}
              </Button>
            </div>
          </>
        )}
        {modal?.kind === 'credits' && (
          <>
            <div className="dialog-summary">
              <span>
                {modal.student.name}
                <br />+{modal.count} {pluralLessons(modal.count)}
              </span>
              <strong>{money(modal.count * modal.student.lesson_price)}</strong>
            </div>
            <p className="action-details">
              После пополнения:{' '}
              <strong>
                {modal.student.balance_lessons + modal.count}{' '}
                {pluralLessons(modal.student.balance_lessons + modal.count)}
              </strong>
              . Сумма появится в доходе за текущий месяц.
            </p>
            {formError && (
              <p role="alert" className="inline-error">
                {formError}
              </p>
            )}
            <div className="dialog-actions">
              <Button
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => setModal(null)}
              >
                Назад
              </Button>
              <Button
                disabled={mutation.isPending}
                onClick={() =>
                  run(
                    () => repository.addCredits(modal.student.id, modal.count, modal.operationId),
                    `Оплата ${money(modal.count * modal.student.lesson_price)} учтена`,
                  )
                }
              >
                {mutation.isPending ? 'Сохраняем…' : 'Оплата получена'}
              </Button>
            </div>
          </>
        )}
        {modal?.kind === 'invite' && (
          <>
            <p className="action-details" style={{ margin: '0 0 16px' }}>
              Для ученика: <strong>{modal.student.name}</strong>
            </p>
            <div className="invite-url">{modal.url}</div>
            <div className="dialog-actions">
              <Button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(modal.url)
                    toast.success('Ссылка скопирована')
                  } catch {
                    toast.error('Не удалось скопировать. Выделите ссылку вручную.')
                  }
                }}
              >
                <Copy size={16} />
                Скопировать ссылку
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  )
}
