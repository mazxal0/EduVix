import {
  ArrowDownLeft,
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Plus,
  ReceiptText,
  TrendingUp,
  UsersRound,
  Video,
  X,
} from 'lucide-react'
import type { Lesson, Snapshot } from '@/types'
import { Button } from './ui/button'
import { Avatar, Balance, Completed, Empty, SectionTitle } from './common'
import { dateKey, money, pluralLessons, time } from '@/lib/format'
export function Today({
  data,
  selectedDay,
  onDay,
  onSchedule,
  onComplete,
  onCancel,
  onNavigate,
}: {
  data: Snapshot
  selectedDay: string
  onDay: (day: string) => void
  onSchedule: () => void
  onComplete: (lesson: Lesson) => void
  onCancel: (lesson: Lesson) => void
  onNavigate: (page: 'inbox' | 'students') => void
}) {
  const tz = data.tutor.timezone
  const today = dateKey(new Date(), tz)
  const month = today.slice(0, 7)
  const revenue = data.payments
    .filter((p) => dateKey(p.created_at, tz).startsWith(month))
    .reduce((n, p) => n + Number(p.amount), 0)
  const debtors = data.students.filter((s) => s.balance_lessons <= 0)
  const unchecked = data.homeworks.filter((h) => h.status === 'submitted')
  const lessons = data.lessons
    .filter((l) => dateKey(l.start_time, tz) === selectedDay)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
  const revenueByDay = Array.from(
    { length: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() },
    (_, i) =>
      data.payments
        .filter((p) => dateKey(p.created_at, tz) === `${month}-${String(i + 1).padStart(2, '0')}`)
        .reduce((n, p) => n + Number(p.amount), 0),
  )
  const maxDailyRevenue = Math.max(1, ...revenueByDay)
  const completed = lessons.filter((l) => l.status === 'completed').length
  const date = new Date(`${selectedDay}T12:00:00`)
  const prettyDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date)
  const moveDay = (n: number) => {
    const d = new Date(date)
    d.setDate(d.getDate() + n)
    onDay(dateKey(d, Intl.DateTimeFormat().resolvedOptions().timeZone))
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">ВАШ РАБОЧИЙ ДЕНЬ</div>
          <h1>
            Всё по плану<span className="title-dot">.</span>
          </h1>
          <p className="muted">Занятия, ученики и важное — в одном месте.</p>
        </div>
        <Button onClick={onSchedule}>
          <Plus size={18} />
          Новое занятие
        </Button>
      </div>
      <div className="metrics">
        <div className="metric">
          <div className="metric-label">
            Доход за месяц
            <span className="metric-icon purple">
              <ReceiptText size={19} />
            </span>
          </div>
          <div className="metric-value">{money(revenue)}</div>
          <div className="metric-foot">
            <span className="metric-trend">
              <ArrowDownLeft size={14} />
              Полученные оплаты
            </span>
            <span>
              {new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: tz }).format(new Date())}
            </span>
          </div>
          <div className="mini-bars" aria-hidden="true">
            {revenueByDay.map((value, i) => (
              <i key={i} style={{ height: `${Math.max(5, (value / maxDailyRevenue) * 100)}%` }} />
            ))}
          </div>
        </div>
        <button className="metric metric-clickable" onClick={() => onNavigate('students')}>
          <div className="metric-label">
            Пора пополнить баланс
            <span className="metric-icon orange">
              <UsersRound size={19} />
            </span>
          </div>
          <div className="metric-value">
            {debtors.length}
            <span className="metric-unit">{debtors.length === 1 ? 'ученик' : 'ученика'}</span>
          </div>
          <div className="metric-foot">
            <span>Нулевой или отрицательный баланс</span>
            <ArrowRight size={16} />
          </div>
        </button>
        <button className="metric metric-clickable" onClick={() => onNavigate('inbox')}>
          <div className="metric-label">
            Ждут проверки
            <span className="metric-icon blue">
              <BookOpenCheck size={19} />
            </span>
          </div>
          <div className="metric-value">
            {unchecked.length}
            <span className="metric-unit">{unchecked.length === 1 ? 'работа' : 'работы'}</span>
          </div>
          <div className="metric-foot">
            <span>Немного обратной связи — большой шаг</span>
            <ArrowRight size={16} />
          </div>
        </button>
      </div>
      <div className="today-columns">
        <section className="schedule-panel panel">
          <div className="schedule-header">
            <SectionTitle
              title="Расписание"
              count={lessons.filter((l) => l.status !== 'cancelled').length}
            />
            <div className="date-controls">
              <Button
                size="icon"
                variant="ghost"
                onClick={() => moveDay(-1)}
                aria-label="Предыдущий день"
              >
                <ChevronLeft size={17} />
              </Button>
              <button onClick={() => onDay(today)} className="day-label">
                {selectedDay === today ? 'Сегодня, ' : ''}
                {prettyDay}
              </button>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => moveDay(1)}
                aria-label="Следующий день"
              >
                <ChevronRight size={17} />
              </Button>
            </div>
          </div>
          <div className="day-progress">
            <span>
              <span className="status-dot" />
              {completed} из {lessons.filter((l) => l.status !== 'cancelled').length} завершено
            </span>
            <span>
              <Clock3 size={14} />
              {tz.replace('Europe/Moscow', 'Москва · UTC+3')}
            </span>
          </div>
          <div className="timeline">
            {lessons.length === 0 ? (
              <Empty icon={<CalendarDays />} title="День свободен">
                <p>Запланируйте занятие или выберите другую дату.</p>
                <Button variant="outline" onClick={onSchedule}>
                  <Plus size={16} />
                  Добавить занятие
                </Button>
              </Empty>
            ) : (
              lessons.map((lesson, index) => {
                const student = data.students.find((s) => s.id === lesson.student_id)!
                return (
                  <div key={lesson.id} className={`timeline-row ${lesson.status}`}>
                    <div className="timeline-time">
                      <strong>{time(lesson.start_time, tz)}</strong>
                      <span>
                        {time(
                          new Date(
                            new Date(lesson.start_time).getTime() +
                              lesson.duration_minutes * 60_000,
                          ).toISOString(),
                          tz,
                        )}
                      </span>
                    </div>
                    <div className="timeline-rail">
                      <span className={`timeline-dot ${index === 1 ? 'filled' : ''}`} />
                    </div>
                    <article className="lesson-card">
                      <div className="lesson-top">
                        <div className="student-identity">
                          <Avatar name={student.name} />
                          <div>
                            <h3>{student.name}</h3>
                            <span className="muted small">{student.subject}</span>
                          </div>
                        </div>
                        <Balance value={student.balance_lessons} />
                      </div>
                      <div className="lesson-topic">{lesson.title}</div>
                      <div className="lesson-bottom">
                        <span className="lesson-duration">
                          <Clock3 size={14} />
                          {lesson.duration_minutes} мин.<span className="separator">·</span>
                          <Video size={15} />
                          Онлайн
                        </span>
                        <div className="lesson-actions">
                          {lesson.status === 'completed' ? (
                            <Completed />
                          ) : lesson.status === 'cancelled' ? (
                            <span className="muted small">Отменено</span>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Отменить занятие: ${student.name}`}
                                onClick={() => onCancel(lesson)}
                              >
                                <X size={15} />
                              </Button>
                              {lesson.external_video_link ? (
                                <Button asChild variant="outline" size="sm">
                                  <a
                                    href={lesson.external_video_link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink size={14} />
                                    На занятие
                                  </a>
                                </Button>
                              ) : (
                                <span className="small muted">Без ссылки</span>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="complete-button"
                                onClick={() => onComplete(lesson)}
                              >
                                <Check size={16} />
                                Завершить
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  </div>
                )
              })
            )}
          </div>
        </section>
        <aside className="right-column">
          <Calendar selectedDay={selectedDay} onDay={onDay} data={data} />
          <section className="panel attention">
            <SectionTitle title="На заметку" />
            <div className="attention-block">
              <span className="attention-icon orange">
                <TrendingUp size={19} />
              </span>
              <div>
                <h3>Баланс под контролем</h3>
                <p>
                  {debtors.length
                    ? `${debtors.length} ученикам нужно пополнить баланс перед следующим занятием.`
                    : 'У всех учеников есть оплаченные занятия.'}
                </p>
                <button className="text-action" onClick={() => onNavigate('students')}>
                  Открыть учеников
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
            {unchecked.length > 0 && (
              <div className="attention-block">
                <span className="attention-icon purple">
                  <BookOpenCheck size={19} />
                </span>
                <div>
                  <h3>Ученики ждут ответа</h3>
                  <p>{unchecked.length} домашние работы готовы к проверке.</p>
                  <div className="avatar-stack">
                    {unchecked.slice(0, 3).map((h) => (
                      <Avatar
                        key={h.id}
                        small
                        name={data.students.find((s) => s.id === h.student_id)!.name}
                      />
                    ))}
                  </div>
                  <button className="text-action" onClick={() => onNavigate('inbox')}>
                    Перейти к проверке
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </section>
          <div className="quiet-note">
            <span className="status-dot" />В вашем ритме. С вниманием к каждому.
          </div>
        </aside>
      </div>
      <div className="page-footer">
        EduVix · Пространство для преподавания
        <span>
          {data.students.length} учеников · {lessons.filter((l) => l.status !== 'cancelled').length}{' '}
          {pluralLessons(lessons.filter((l) => l.status !== 'cancelled').length)} на выбранный день
        </span>
      </div>
    </>
  )
}
function Calendar({
  selectedDay,
  onDay,
  data,
}: {
  selectedDay: string
  onDay: (day: string) => void
  data: Snapshot
}) {
  const day = new Date(`${selectedDay}T12:00:00Z`)
  const year = day.getUTCFullYear()
  const month = day.getUTCMonth()
  const offset = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const monthTitle = new Intl.DateTimeFormat('ru-RU', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(day)
    .replace(' г.', '')
  const lessonDays = new Set(
    data.lessons
      .filter((l) => l.status !== 'cancelled')
      .map((l) => dateKey(l.start_time, data.tutor.timezone)),
  )
  const moveMonth = (n: number) => onDay(dateKey(new Date(Date.UTC(year, month + n, 1, 12)), 'UTC'))
  return (
    <section className="panel calendar">
      <div className="calendar-heading">
        <h2>{monthTitle}</h2>
        <div>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => moveMonth(-1)}
            aria-label="Предыдущий месяц"
          >
            <ChevronLeft size={16} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => moveMonth(1)}
            aria-label="Следующий месяц"
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>
      <div className="calendar-grid">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((w) => (
          <span className="weekday" key={w}>
            {w}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`empty-${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`
          return (
            <button
              key={key}
              className={`${key === selectedDay ? 'selected' : ''} ${lessonDays.has(key) ? 'has-lessons' : ''}`}
              aria-label={`${i + 1} ${monthTitle}`}
              aria-pressed={key === selectedDay}
              onClick={() => onDay(key)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <div className="calendar-legend">
        <span className="status-dot" />
        Есть запланированные занятия
      </div>
    </section>
  )
}
