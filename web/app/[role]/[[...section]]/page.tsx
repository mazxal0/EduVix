import {serverText} from "../../server-language";
import {privateMetadata} from '../../seo';
export async function generateMetadata(){const tr=await serverText();return {...privateMetadata,title:tr("Workspace — EduVix")};}
import { notFound } from 'next/navigation';
import { Workspace } from '../../ui';
import type { Role } from '../../model';

const sections: Record<Role, string[]> = {
  teacher: ['overview','crm','schedule','lessons','finance','settings','homework','tasks', "constructor", 'students', 'analytics', 'profile'],
  student: ['overview', 'assignments', 'progress', 'profile'],
  admin: ['overview', 'users', 'profile'],
};

export default async function Page({ params }: { params: Promise<{ role: string; section?: string[] }> }) {
  const { role, section = [] } = await params;
  if (!Object.hasOwn(sections, role)) notFound();
  const current = section[0] ?? 'overview';
  const detail = section.length === 2 && ((role === 'student' && current === 'assignments') || (role === 'teacher' && current === 'analytics')) && /^\d+$/.test(section[1]);
  if (!sections[role as Role].includes(current) || (section.length > 1 && !detail)) notFound();
  return <Workspace role={role as Role} section={current} workId={detail ? section[1] : undefined} />;
}
