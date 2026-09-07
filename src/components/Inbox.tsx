import { useState } from 'react'
import {
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Image,
  RotateCcw,
  RotateCw,
  Send,
  Sun,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { Homework, ReviewInput, Snapshot } from '@/types'
import { Avatar, Empty } from './common'
import { Button } from './ui/button'
import { Slider } from './ui/slider'
import { time } from '@/lib/format'
export function Inbox({
  data,
  onReview,
  busy,
}: {
  data: Snapshot
  onReview: (input: ReviewInput) => void
  busy: boolean
}) {
  const [filter, setFilter] = useState<'submitted' | 'history'>('submitted')
  const [selected, setSelected] = useState<string | null>(null)
  const works = data.homeworks
    .filter((h) =>
      filter === 'submitted'
        ? h.status === 'submitted'
        : h.status === 'reviewed' || h.status === 'rejected',
    )
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  const current = works.find((h) => h.id === selected) || works[0]
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">ОБРАТНАЯ СВЯЗЬ, КОТОРАЯ ПОМОГАЕТ</div>
          <h1>
            Проверка работ<span className="title-dot">.</span>
          </h1>
          <p className="muted">Удобно рассмотреть. Легко объяснить.</p>
        </div>
        <div className="filter-pills" role="group" aria-label="Статус работ">
          <button
            className={`filter-pill ${filter === 'submitted' ? 'active' : ''}`}
            aria-pressed={filter === 'submitted'}
            onClick={() => setFilter('submitted')}
          >
            На проверке · {data.homeworks.filter((h) => h.status === 'submitted').length}
          </button>
          <button
            className={`filter-pill ${filter === 'history' ? 'active' : ''}`}
            aria-pressed={filter === 'history'}
            onClick={() => setFilter('history')}
          >
            Проверенные
          </button>
        </div>
      </div>
      {!current ? (
        <section className="panel">
          <Empty
            icon={<BookOpenCheck />}
            title={
              filter === 'submitted'
                ? 'Всё проверено. Можно выдохнуть.'
                : 'Здесь будут проверенные работы'
            }
          >
            <p>
              {filter === 'submitted'
                ? 'Новые домашние работы из Telegram появятся здесь.'
                : 'Принятые работы и задания на доработку сохраняются в истории.'}
            </p>
          </Empty>
        </section>
      ) : (
        <section className="panel inbox-layout">
          <div className="inbox-list" aria-label="Домашние работы">
            <div className="inbox-list-heading">
              {filter === 'submitted' ? 'ЖДУТ ВАШЕГО ОТВЕТА' : 'ИСТОРИЯ ПРОВЕРКИ'} · {works.length}
            </div>
            {works.map((h) => {
              const student = data.students.find((s) => s.id === h.student_id)!
              const lesson = data.lessons.find((l) => l.id === h.lesson_id)
              return (
                <button
                  className={`inbox-item ${h.id === current.id ? 'selected' : ''}`}
                  key={h.id}
                  onClick={() => setSelected(h.id)}
                  aria-pressed={h.id === current.id}
                >
                  <div className="inbox-item-title">
                    <div className="student-identity">
                      <Avatar name={student.name} />
                      <div>
                        <h3>{student.name}</h3>
                        <span className="small muted">{student.subject}</span>
                      </div>
                    </div>
                  </div>
                  <div className="inbox-item-topic">{lesson?.title || 'Домашняя работа'}</div>
                  <div className="inbox-item-meta">
                    <span>
                      <Image size={12} />
                      {h.attachments.length} фото
                    </span>
                    <span>{time(h.created_at, data.tutor.timezone)}</span>
                  </div>
                </button>
              )
            })}
          </div>
          <ReviewDetail
            key={current.id}
            homework={current}
            data={data}
            busy={busy}
            onReview={onReview}
          />
        </section>
      )}
    </>
  )
}
function ReviewDetail({
  homework,
  data,
  onReview,
  busy,
}: {
  homework: Homework
  data: Snapshot
  onReview: (input: ReviewInput) => void
  busy: boolean
}) {
  const [imageIndex, setImageIndex] = useState(0)
  const [rotation, setRotation] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [contrast, setContrast] = useState(100)
  const [brightness, setBrightness] = useState(100)
  const [grade, setGrade] = useState(homework.grade?.toString() || '')
  const [comment, setComment] = useState(homework.teacher_comment || '')
  const [error, setError] = useState('')
  const [broken, setBroken] = useState(false)
  const student = data.students.find((s) => s.id === homework.student_id)!
  const lesson = data.lessons.find((l) => l.id === homework.lesson_id)
  const attachment = homework.attachments[imageIndex]
  const reset = () => {
    setRotation(0)
    setZoom(1)
    setContrast(100)
    setBrightness(100)
  }
  const submit = (status: 'reviewed' | 'rejected') => {
    const value = grade === '' ? null : Number(grade)
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 100))
      return setError('Введите оценку от 0 до 100 или оставьте поле пустым.')
    if (status === 'rejected' && !comment.trim())
      return setError('Подскажите ученику, что нужно исправить.')
    setError('')
    onReview({ id: homework.id, status, grade: value, comment: comment.trim() })
  }
  return (
    <div className="inbox-content">
      <div className="review-header">
        <div>
          <h2>{lesson?.title || 'Домашняя работа'}</h2>
          <span className="small muted">
            {student.name} ·{' '}
            {new Intl.DateTimeFormat('ru-RU', {
              day: 'numeric',
              month: 'long',
              timeZone: data.tutor.timezone,
            }).format(new Date(homework.created_at))}
          </span>
        </div>
        <span className="balance balance-positive">
          {homework.status === 'submitted'
            ? 'На проверке'
            : homework.status === 'reviewed'
              ? 'Принято'
              : 'На доработке'}
        </span>
      </div>
      <div className="image-toolbar">
        <div className="image-controls">
          <Button
            size="icon"
            variant="ghost"
            disabled={imageIndex === 0}
            aria-label="Предыдущее фото"
            onClick={() => {
              setImageIndex((i) => i - 1)
              setBroken(false)
              reset()
            }}
          >
            <ChevronLeft size={17} />
          </Button>
          <span>
            {attachment ? imageIndex + 1 : 0} / {homework.attachments.length}
          </span>
          <Button
            size="icon"
            variant="ghost"
            disabled={imageIndex >= homework.attachments.length - 1}
            aria-label="Следующее фото"
            onClick={() => {
              setImageIndex((i) => i + 1)
              setBroken(false)
              reset()
            }}
          >
            <ChevronRight size={17} />
          </Button>
        </div>
        <div className="image-controls">
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            aria-label="Повернуть на 90 градусов"
          >
            <RotateCw size={17} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={zoom <= 0.5}
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            aria-label="Уменьшить"
          >
            <ZoomOut size={17} />
          </Button>
          <span>{Math.round(zoom * 100)}%</span>
          <Button
            size="icon"
            variant="ghost"
            disabled={zoom >= 3}
            onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
            aria-label="Увеличить"
          >
            <ZoomIn size={17} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={reset}
            aria-label="Сбросить настройки изображения"
          >
            <RotateCcw size={16} />
          </Button>
        </div>
      </div>
      <div className="image-stage">
        {attachment?.storage_url && !broken ? (
          <div
            className="image-wrap"
            style={{ width: `${350 * zoom}px`, height: `${(rotation % 180 ? 350 : 470) * zoom}px` }}
          >
            <img
              src={attachment.storage_url}
              alt={`Домашняя работа ${student.name}, страница ${imageIndex + 1}`}
              onError={() => setBroken(true)}
              style={{
                transform: `rotate(${rotation}deg) scale(${zoom})`,
                filter: `contrast(${contrast}%) brightness(${brightness}%)`,
              }}
            />
          </div>
        ) : (
          <div className="image-fallback">
            {broken || attachment
              ? 'Изображение недоступно. Обновите страницу, чтобы получить новую ссылку.'
              : 'У этой работы нет вложений.'}
          </div>
        )}
      </div>
      <div className="image-settings">
        <label>
          <Sun size={14} />
          Яркость
          <Slider
            label="Яркость"
            min={50}
            max={200}
            step={10}
            value={brightness}
            onValueChange={setBrightness}
          />
        </label>
        <label>
          <Contrast size={14} />
          Контраст
          <Slider
            label="Контраст"
            min={50}
            max={250}
            step={10}
            value={contrast}
            onValueChange={setContrast}
          />
        </label>
      </div>
      {homework.status === 'submitted' ? (
        <form
          className="review-form"
          onSubmit={(e) => {
            e.preventDefault()
            submit('reviewed')
          }}
        >
          <div className="review-form-top">
            <h3>Ваш комментарий</h3>
            <label className="grade-input">
              Оценка
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                placeholder="0–100"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                aria-label="Оценка"
              />
            </label>
          </div>
          <label>
            <span className="sr-only">Комментарий ученику</span>
            <textarea
              maxLength={3000}
              placeholder="Что получилось хорошо? На что обратить внимание?"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              aria-label="Комментарий ученику"
            />
          </label>
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <div className="review-submit-row">
            <span>
              <Send size={13} />
              Ответ придёт ученику в Telegram
            </span>
            <div>
              <Button
                variant="outline"
                type="button"
                disabled={busy}
                onClick={() => submit('rejected')}
              >
                <Undo2 size={15} />
                На доработку
              </Button>
              <Button type="submit" disabled={busy}>
                <Check size={16} />
                {busy ? 'Сохраняем…' : 'Принять'}
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <div className="review-history-message">
          <strong>Оценка: {homework.grade ?? 'без оценки'}</strong>
          <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>
            {homework.teacher_comment || 'Без комментария'}
          </p>
        </div>
      )}
    </div>
  )
}
