import type { ReactNode } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { initials, pluralLessons } from '@/lib/format'
export function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  const color = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 5
  return (
    <span className={`avatar avatar-${color} ${small ? 'avatar-small' : ''}`}>
      {initials(name)}
    </span>
  )
}
export function Balance({ value }: { value: number }) {
  return (
    <span className={`balance ${value > 0 ? 'balance-positive' : 'balance-negative'}`}>
      <span className="status-dot" />
      {value} {pluralLessons(value)}
    </span>
  )
}
export function Empty({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <div className="muted">{children}</div>
    </div>
  )
}
export function SectionTitle({
  title,
  count,
  action,
  onAction,
}: {
  title: string
  count?: number
  action?: string
  onAction?: () => void
}) {
  return (
    <div className="section-heading">
      <h2>
        {title}
        {count !== undefined && <span className="count">{count}</span>}
      </h2>
      {action && (
        <button className="text-action" onClick={onAction}>
          {action}
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
}
export function Completed() {
  return (
    <span className="completed">
      <Check size={15} />
      Завершено
    </span>
  )
}
