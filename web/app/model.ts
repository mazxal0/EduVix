import type {Translator} from "./messages";
import {browserText} from "./messages";
export type Role = 'admin' | 'teacher' | 'student';
export type Theme = 'light' | 'dark' | 'system';
export type Subject = 'cs' | 'math';
export type User = { verified?:boolean; id: number; name: string; email: string; role: Role; theme: Theme };
export type Account = Pick<User, 'id' | 'name' | 'email' | 'role'> & { active: boolean };
export type Student = Pick<User, 'id' | 'name' | 'email'> & { assigned: number; completed: number; average: number | null };
export type Format = 'short' | 'sequence' | 'extended';
export type Task = { id: number; subject: Subject; number: number; title: string; prompt: string; answer?: string; points: number; format?: Format; media?: string[]; solution?: string; topic?: string; difficulty?: 'basic'|'medium'|'hard'; estimate?: number; comparison?: 'auto'|'exact'; demo_key?: string };
export type Work = { id: number; title: string; subject: Subject; count: number; student: string; due: string | null; score: number | null; total: number | null; submitted_at: string | null; minutes: number; ends_at: string | null; started_at: string | null; pending: boolean | null; current_attempt: number; max_attempts: number; feedback: 'each'|'last'|'never'; attempt_no: number | null; instructions: string; teacher_comment: string | null };
export type WorkDetail = Work & { tasks: Task[]; answers: string[] | null; marks: boolean[] | null; task_comments?:string[]|null; manual_points: number[] | null };
export type Roster = { teacher_id: number; student_id: number; teacher: string; student: string };
export type Stats = { users: number; active: number; teachers: number; students: number; works: number; attempts: number; recent: number };

export const labels = (tr: Translator) => ({ teacher: tr("Teacher"), student: tr("Student"), admin: tr("Administrator") });
export const subjects = (tr: Translator) => ({ cs: tr("Computer science"), math: tr("Mathematics") });
export const mean = (rows: Work[]) => {
  const done = rows.filter(w => w.total && w.score !== null && !w.pending);
  return done.length ? Math.round(done.reduce((sum, w) => sum + 100 * w.score! / w.total!, 0) / done.length) + '%' : '—';
};
export function day(date: string) {
  const value = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date + 'T12:00:00' : date;
  return new Date(value).toLocaleDateString(browserText("en-GB"), { day: 'numeric', month: 'short' });
}

export class APIError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api' + path, {
    method, signal,
    ...(method === 'GET' ? {} : body instanceof FormData ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new APIError(data?.error ?? browserText("Request failed"), response.status);
  return data as T;
}
