import { Check, Plus, Search, Send, UsersRound } from 'lucide-react'
import { useState } from 'react'
import type { Snapshot, Student } from '@/types'
import { Avatar, Balance, Empty } from './common'
import { Button } from './ui/button'
import { money } from '@/lib/format'
export function Students({
  data,
  onAdd,
  onCredits,
  onInvite,
}: {
  data: Snapshot
  onAdd: () => void
  onCredits: (student: Student, count: number) => void
  onInvite: (student: Student) => void
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const students = data.students.filter(
    (s) =>
      `${s.name} ${s.subject} ${s.phone}`
        .toLocaleLowerCase('ru')
        .includes(search.toLocaleLowerCase('ru')) &&
      (filter !== 'low' || s.balance_lessons <= 0) &&
      (filter !== 'unlinked' || !s.telegram_user_id),
  )
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">КАЖДЫЙ УЧЕНИК НА ВИДУ</div>
          <h1>
            Ученики и баланс<span className="title-dot">.</span>
          </h1>
          <p className="muted">Оплаты и связь с учениками, без лишних таблиц.</p>
        </div>
        <Button onClick={onAdd}>
          <Plus size={18} />
          Добавить ученика
        </Button>
      </div>
      <div className="crm-summary">
        <span>
          Всего учеников <strong>{data.students.length}</strong>
        </span>
        <span>
          Подключены к Telegram{' '}
          <strong>{data.students.filter((s) => s.telegram_user_id).length}</strong>
        </span>
        <span>
          Нужна оплата <strong>{data.students.filter((s) => s.balance_lessons <= 0).length}</strong>
        </span>
      </div>
      <div className="toolbar">
        <div className="filter-pills" role="group" aria-label="Фильтр учеников">
          {[
            { id: 'all', label: 'Все ученики' },
            { id: 'low', label: 'Нужна оплата' },
            { id: 'unlinked', label: 'Без Telegram' },
          ].map((f) => (
            <button
              key={f.id}
              className={`filter-pill ${filter === f.id ? 'active' : ''}`}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="search-field">
          <Search size={17} />
          <input
            type="search"
            placeholder="Найти ученика"
            aria-label="Найти ученика"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <section className="panel">
        <div className="table-container">
          <table className="students-table">
            <thead>
              <tr>
                <th>Ученик</th>
                <th>Баланс</th>
                <th>Цена занятия</th>
                <th>Добавить оплату</th>
                <th>Telegram</th>
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td>
                    <div className="student-identity">
                      <Avatar name={student.name} />
                      <div>
                        <h3>{student.name}</h3>
                        <span className="small muted">
                          {student.subject || 'Предмет не указан'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Balance value={student.balance_lessons} />
                  </td>
                  <td>
                    {money(student.lesson_price)}
                    <div className="small muted">за занятие</div>
                  </td>
                  <td>
                    <div className="quick-credits">
                      {[1, 4, 8].map((n) => (
                        <button
                          key={n}
                          onClick={() => onCredits(student, n)}
                          aria-label={`Добавить ${n} занятий: ${student.name}`}
                        >
                          +{n}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td>
                    {student.telegram_user_id ? (
                      <span className="telegram-connected">
                        <Check size={14} />
                        Подключён
                      </span>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => onInvite(student)}>
                        <Send size={13} />
                        Пригласить
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {students.length === 0 && (
          <Empty
            icon={<UsersRound />}
            title={data.students.length ? 'Никого не нашли' : 'Начнём с первого ученика'}
          >
            <p>
              {data.students.length
                ? 'Измените запрос или фильтр.'
                : 'Добавьте ученика, укажите цену занятия и пригласите его в Telegram.'}
            </p>
            {data.students.length === 0 && <Button onClick={onAdd}>Добавить ученика</Button>}
          </Empty>
        )}
        <div className="table-footer">
          Показано {students.length} из {data.students.length} · Оплата учитывается по цене занятия
          на момент пополнения
        </div>
      </section>
    </>
  )
}
