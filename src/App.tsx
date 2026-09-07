import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpenCheck,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  UsersRound,
  Wifi,
} from 'lucide-react'
import { Button } from './components/ui/button'
import { Workspace } from './components/Workspace'
import { Avatar } from './components/common'
import {
  configurationError,
  demoRepository,
  isDemo,
  supabase,
  SupabaseRepository,
} from './lib/repository'
import type { Session } from '@supabase/supabase-js'
import { toast } from 'sonner'
type Page = 'today' | 'inbox' | 'students'
const pageFromHash = (): Page =>
  location.hash === '#inbox' ? 'inbox' : location.hash === '#students' ? 'students' : 'today'
export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(isDemo)
  const [page, setPage] = useState<Page>(pageFromHash)
  const client = useQueryClient()
  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) toast.error('Не удалось восстановить вход')
      setSession(data.session)
      setAuthReady(true)
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setAuthReady(true)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])
  useEffect(() => {
    const listener = () => setPage(pageFromHash())
    window.addEventListener('hashchange', listener)
    return () => window.removeEventListener('hashchange', listener)
  }, [])
  const repository = useMemo(
    () => (isDemo ? demoRepository : new SupabaseRepository(session?.user.id || '')),
    [session?.user.id],
  )
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['workspace', session?.user.id || 'demo'],
    queryFn: () => repository.load(),
    enabled: authReady && (isDemo || !!session),
    refetchInterval: isDemo ? false : 60_000,
  })
  const navigate = (p: Page) => {
    location.hash = p
    setPage(p)
  }
  if (configurationError)
    return (
      <div className="auth-page">
        <h1>Не удалось подключиться</h1>
        <p>{configurationError}</p>
      </div>
    )
  if (!authReady)
    return (
      <div className="loading-page" role="status">
        Открываем кабинет…
      </div>
    )
  if (!isDemo && !session) return <SignIn />
  const title =
    page === 'today' ? 'Сегодня' : page === 'inbox' ? 'Проверка работ' : 'Ученики и баланс'
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a href="#today" className="brand">
          <span className="brand-icon">
            <GraduationCap size={23} />
          </span>
          EduVix
          <span className="brand-dot" />
        </a>
        <div className="workspace-label">КАБИНЕТ ПРЕПОДАВАТЕЛЯ</div>
        <nav aria-label="Основная навигация">
          {(
            [
              { id: 'today', icon: LayoutDashboard, label: 'Сегодня' },
              { id: 'inbox', icon: BookOpenCheck, label: 'Проверка работ' },
              { id: 'students', icon: UsersRound, label: 'Ученики и баланс' },
            ] as const
          ).map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`nav-item ${page === item.id ? 'active' : ''}`}
              aria-current={page === item.id ? 'page' : undefined}
            >
              <item.icon size={20} />
              <span>{item.label}</span>
              {item.id === 'inbox' &&
                !!data?.homeworks.filter((h) => h.status === 'submitted').length && (
                  <span className="nav-count">
                    {data.homeworks.filter((h) => h.status === 'submitted').length}
                  </span>
                )}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="bot-status">
            <span className="bot-status-icon">
              <Wifi size={18} />
            </span>
            <div>
              <strong>Telegram для учеников</strong>
              <span>{isDemo ? 'Демонстрационный режим' : 'Приглашения в разделе учеников'}</span>
            </div>
          </div>
          <div className="profile">
            <Avatar name={data?.tutor.name || 'Преподаватель'} />
            <div>
              <strong>{data?.tutor.name || 'Преподаватель'}</strong>
              <span>Личный кабинет</span>
            </div>
            {!isDemo && (
              <button
                aria-label="Выйти"
                className="signout"
                onClick={async () => {
                  const { error } = await supabase!.auth.signOut()
                  if (error) toast.error('Не удалось выйти')
                  else client.clear()
                }}
              >
                <LogOut size={17} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            Моё пространство
            <ChevronRight size={14} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-date">
            <CalendarDays size={16} />
            {new Intl.DateTimeFormat('ru-RU', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              timeZone: data?.tutor.timezone || 'Europe/Moscow',
            }).format(new Date())}
          </div>
        </header>
        <main>
          {isDemo && (
            <div className="demo-banner">
              <span className="status-dot" />
              <span>
                Демо-кабинет{' '}
                <span className="demo-extra">
                  · Можно пробовать все действия. Изменения сбросятся при перезагрузке.
                </span>
              </span>
              <span className="demo-pill">MVP</span>
            </div>
          )}
          {error ? (
            <div className="error-panel" role="alert">
              <h2>Не удалось загрузить кабинет</h2>
              <p>{error.message}</p>
              <Button onClick={() => refetch()}>Повторить</Button>
            </div>
          ) : isPending || !data ? (
            <div className="loading-page" role="status">
              Загружаем занятия и учеников…
            </div>
          ) : (
            <Workspace data={data} page={page} repository={repository} onNavigate={navigate} />
          )}
        </main>
      </div>
    </div>
  )
}
function SignIn() {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <div className="auth-page">
      <div className="auth-card">
        <a href="#" className="brand">
          <span className="brand-icon">
            <GraduationCap />
          </span>
          EduVix
        </a>
        <h1>
          Ваш кабинет.
          <br />
          Ваш ритм.
        </h1>
        <p className="muted">Вход для преподавателей. Ученики остаются в Telegram.</p>
        {sent ? (
          <div className="auth-success" role="status">
            <h2>Проверьте почту</h2>
            <p>Ссылка для входа отправлена на {email}.</p>
            <Button variant="outline" onClick={() => setSent(false)}>
              Указать другой адрес
            </Button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              const { error } = await supabase!.auth.signInWithOtp({
                email,
                options: {
                  emailRedirectTo: location.origin,
                  data: {
                    name: name.trim(),
                    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                  },
                },
              })
              setBusy(false)
              if (error) toast.error(error.message)
              else setSent(true)
            }}
          >
            <label>
              Как к вам обращаться
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                required
                autoComplete="name"
                placeholder="Александра"
              />
            </label>
            <label>
              Электронная почта
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </label>
            <Button disabled={busy} type="submit">
              {busy ? 'Отправляем…' : 'Получить ссылку для входа'}
            </Button>
            <p className="small muted">Без пароля. Новый кабинет создастся автоматически.</p>
          </form>
        )}
      </div>
    </div>
  )
}
