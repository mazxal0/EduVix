'use client';

import {Select} from "./select";
import Link from 'next/link';
import { ArrowUpRight, BookOpen, Braces, Calculator, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, day, mean, subjects } from './model';
import {Builder} from './builder';
import {AttemptComment} from './attempt-comment';
import {AttemptSettings} from './attempt-settings';
import {ProgressCharts} from './progress-charts';
import {RichText,TaskEditor} from './task-editor';
import {InvitePanel} from './links';
import type { Role, Student, Subject, Task, Work, WorkDetail } from './model';
import { Empty, ErrorLine, Heading, Loading, Metrics, useAction, useData, useSession } from './ui';

type LearningRole = Exclude<Role, 'admin'>;
export function LearningPage({ role, section, workId }: { role: LearningRole; section: string; workId?: string }) {
  if (workId) return <WorkPage id={workId} role={role} />;
  if (section === 'overview') return <Overview role={role} />;
  if (section === 'tasks') return <TaskBank />;
  if (section === 'constructor') return <Builder />;
  if (section === 'students') return <Students />;
  if (section === 'assignments') return <Assignments />;
  return <Analytics role={role} />;
}
function SubjectBadge({ subject }: { subject: Subject }) {
  const Icon = subject === 'cs' ? Braces : Calculator;
  return <span className={'pill ' + subject}><Icon size={14} aria-hidden />{subjects[subject]}</span>;
}
function SubjectFilter({ value, set }: { value: string; set: (v: string) => void }) {
  return <div className="filters" aria-label="Предмет">{[['','Все предметы'],...Object.entries(subjects)].map(([key, label]) => <button className="button" key={key} aria-pressed={key === value} onClick={() => set(key)}>{label}</button>)}</div>;
}
export function WorkList({ rows, role }: { rows: Work[]; role: LearningRole }) {
  if (!rows.length) return <Empty>Здесь пока нет работ.</Empty>;
  return <div className={role === 'student' ? 'work-grid' : 'rows'}>{rows.map(w => <Link className={role === 'student' ? 'card work-card' : 'row work-row'} key={w.id+'-'+(w.attempt_no??'current')} href={'/' + role + (role === 'student' ? '/assignments/' : '/analytics/') + w.id + (w.attempt_no?'?attempt='+w.attempt_no:'')}>
    <div><SubjectBadge subject={w.subject} /><h3>{w.title}</h3><p className="muted">{role === 'teacher' ? w.student + ' · ' : ''}{w.count} зад.{w.attempt_no?' · Попытка '+w.attempt_no:''}{w.due && ' · Срок ' + day(w.due)}</p></div>
    <span className={'pill ' + (w.score !== null ? 'success' : '')}>{w.score === null ? 'Ожидает сдачи' : w.pending ? 'На проверке' : w.score + ' / ' + w.total}</span>
    <ArrowUpRight size={18} aria-hidden />
  </Link>)}</div>;
}
function Overview({ role }: { role: LearningRole }) {
  const { user } = useSession();
  const { data, error } = useData<Work[]>('/works');
  const student = role === 'student';
  const rows = data ?? [];
  const submitted = rows.filter(w => w.score !== null).length;
  return <><Heading tag={student ? 'Панель ученика' : 'Панель преподавателя'} title={student ? 'Привет, ' + user.name.split(' ')[0] + '!' : 'Рабочий обзор'} action={<Link className="button primary" href={student?'/student/assignments':'/teacher/constructor'}>{student?'К моим работам':'Новая работа'}</Link>} />
    {error ? <ErrorLine message={error} /> : !data ? <Loading /> : <>
      <Metrics items={[[student ? 'Мне назначено' : 'Назначено', rows.length],['Сдано',submitted],['Средний результат',mean(rows)]]} />
      <section className={student ? 'section' : 'card section'}><h2>{student ? 'Последние назначения' : 'Последние работы'}</h2><WorkList rows={rows.slice(0,4)} role={role} /></section>
    </>}
  </>;
}
const blank: Task = { id: 0, subject: 'cs', number: 1, title: '', prompt: '', answer: '', points: 1 };
function TaskBank() {
  const [filter, setFilter] = useState('');
  const [editing, edit] = useState<Task | null>(null);
 const [search,setSearch]=useState('');
  const [version, refresh] = useState(0);
  const { data, error } = useData<Task[]>('/teacher/tasks', version);
  const action = useAction();
  const list = data?.filter(t => (!filter || t.subject === filter)&&(!search||(t.title+' '+(t.topic??'')+' '+t.prompt).toLocaleLowerCase('ru-RU').includes(search.toLocaleLowerCase('ru-RU'))));
  return <><Heading tag="Материалы" title="Банк заданий" action={<button className="button primary" onClick={() => { action.clear(); edit({ ...blank, subject: (filter || 'cs') as Subject }); }}><Plus size={17} aria-hidden />Добавить задание</button>} />
  <SubjectFilter value={filter} set={setFilter} /><label className="bank-search">Поиск<input type="search" placeholder="Название или тема" value={search} onChange={e=>setSearch(e.target.value)}/></label><ErrorLine message={error} /><ErrorLine message={action.error} />
  {editing && <TaskEditor key={editing.id} task={editing} onCancel={()=>edit(null)} onSave={t=>{edit(null);setFilter(t.subject);refresh(v=>v+1)}} onDelete={()=>{edit(null);refresh(v=>v+1)}} />}
  {!list ? !error && <Loading /> : !list.length ? <Empty>Добавьте первое задание по этому предмету.</Empty> : <div className="stack">{list.map(t => <article key={t.id} className="card"><div className="row"><div><SubjectBadge subject={t.subject} /><h3>№ {t.number} · {t.title}</h3></div><button className="button" onClick={() => { action.clear(); edit(t); window.scrollTo(0,0); }}>Редактировать</button></div><p className="task-meta">{t.topic}{t.demo_key?' · Демо':''} · {t.points} б. · ≈ {t.estimate??5} мин.</p><details><summary>Условие и ответ</summary><RichText text={t.prompt} media={t.media} /><p className="muted">Ответ {t.answer||'Ручная проверка'}</p></details></article>)}</div>}
  </>;
}
function Students() {
  const { data, error } = useData<Student[]>('/teacher/students');
  return <><Heading tag="Группа" title="Ученики" /><InvitePanel /><ErrorLine message={error} />
  {!data ? !error && <Loading /> : !data.length ? <Empty>Поделитесь приглашением, чтобы добавить учеников.</Empty> : <div className="card">{data.map(s => <Link className="row work-row" key={s.id} href={'/teacher/analytics?student=' + s.id}><div><h3>{s.name}</h3><p className="muted">{s.email} · Сдано {s.completed} из {s.assigned}</p></div><span className="pill success">{s.average === null ? '—' : s.average + '%'}</span><ArrowUpRight size={18} aria-hidden /></Link>)}</div>}</>;
}
function Assignments() {
  const [filter, setFilter] = useState('');
  const { data, error } = useData<Work[]>('/works');
  return <><Heading tag="Моя подготовка" title="Мои работы" /><SubjectFilter value={filter} set={setFilter} /><ErrorLine message={error} />{data ? <WorkList rows={data.filter(w => !filter || w.subject === filter)} role="student" /> : !error && <Loading />}</>;
}
function Analytics({ role }: { role: LearningRole }) {
  const [filter, setFilter] = useState('');
  const [student, setStudent] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('student') ?? '');
  const teacher = role === 'teacher';
  const group = useData<Student[]>(teacher ? '/teacher/students' : null);
  const query = new URLSearchParams();
  if (filter) query.set('subject',filter);
  if (student) query.set('student',student);
  const { data, error } = useData<Work[]>('/analytics?' + query.toString());
  const done = data?.filter(w => w.score !== null) ?? [];
  return <><Heading tag="Результаты" title={teacher ? 'Аналитика' : 'Мой прогресс'} /><SubjectFilter value={filter} set={setFilter} />
    {teacher && <label className="filter-select">Ученик<Select value={student} onChange={e => setStudent(e.target.value)}><option value="">Все ученики</option>{group.data?.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</Select></label>}
    <ErrorLine message={error || group.error} />{data ? <>
      <Metrics items={[[teacher ? 'Попыток в выборке' : 'Мои попытки',data.length],['Сдано',done.length],['Средний результат',mean(data)]]} />
      <ProgressCharts rows={data}/>
      <div className="card subject-summary"><h2>По предметам</h2>{Object.entries(subjects).filter(([key]) => !filter || key === filter).map(([key, label]) => {
        const result = mean(done.filter(w => w.subject === key));
        return <div key={key}><div className="row"><span>{label}</span><strong>{result}</strong></div><div className="track"><div style={{width: result === '—' ? '0%' : result}} /></div></div>;
      })}</div>
      <section className={teacher ? 'card section' : 'section'}><h2>История сдач</h2><WorkList rows={done} role={role} /></section>
    </> : !error && <Loading />}
  </>;
}
type AttemptSummary={attempt_no:number;score:number;total:number;pending:boolean;submitted_at:string};
function WorkPage({id,role}:{id:string;role:LearningRole}){
 const [version,refresh]=useState(0);
 const [selected,select]=useState(()=>typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('attempt')??'');
 const history=useData<AttemptSummary[]>('/works/'+id+'/history',version);
 const {data,error}=useData<WorkDetail>('/works/'+id+(selected?'?attempt='+selected:''),version);
 if(error)return <ErrorLine message={error}/>;
 if(!data)return <Loading/>;
 return <>{role==='teacher'&&<AttemptSettings key={data.max_attempts+data.feedback} path={'/teacher/works/'+id+'/settings'} maxAttempts={data.max_attempts} feedback={data.feedback} onSaved={()=>refresh(v=>v+1)}/>}<div className="attempt-toolbar"><label>Просмотр попытки<Select aria-label="Просмотр попытки" value={selected} onChange={e=>select(e.target.value)}><option value="">Текущая попытка · {data.current_attempt} / {data.max_attempts}</option>{history.data?.map(a=><option value={a.attempt_no} key={a.attempt_no}>Попытка {a.attempt_no} · {a.score} / {a.total}{a.pending?' · На проверке':''}</option>)}</Select></label></div><ErrorLine message={history.error}/><WorkContent key={data.id+'-'+(data.attempt_no??data.current_attempt)+'-'+(data.score!==null)} data={data} role={role} onUpdate={reset=>{if(reset)select('');refresh(v=>v+1)}}/></>;
}

function WorkContent({data,role,onUpdate}:{data:WorkDetail;role:LearningRole;onUpdate:(reset?:boolean)=>void}){
 const action=useAction();
 const {user}=useSession();
 const [now,setNow]=useState(Date.now);
 const student=role==='student';
 const review=data.score!==null;
 const hasManual=data.tasks.some(t=>t.format==='extended');
 const waiting=student&&!review&&data.minutes>0&&!data.started_at;
 const remaining=data.ends_at?Math.max(0,Math.ceil((Date.parse(data.ends_at)-now)/1000)):null;
 const expired=student&&!review&&remaining===0;
 const storageKey='vektor-work:'+user.id+':'+data.id+':'+data.current_attempt;
 const [draft,setDraft]=useState<string[]>(()=>{
  try{return student&&!review?JSON.parse(localStorage.getItem(storageKey)??'[]'):[]}catch{return []}
 });
 useEffect(()=>{
  if(!student||review||!data.ends_at)return;
  const timer=setInterval(()=>setNow(Date.now()),250);
  return ()=>clearInterval(timer);
 },[student,review,data.ends_at]);
 const setAnswer=(i:number,value:string)=>{
  const next=[...draft];next[i]=value;setDraft(next);
  try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{}
 };
 return <><Link className="back" href={student?'/student/assignments':'/teacher/analytics'}>← К списку работ</Link><Heading tag={subjects[data.subject]} title={data.title} subtitle={(student?'Работа для самостоятельного решения':'Ученик: '+data.student)+(data.due?' · Срок '+day(data.due):'')} />
 <p className="muted">Попытка {data.attempt_no??data.current_attempt} из {data.max_attempts} · {data.feedback==='each'?'Эталоны после сдачи':data.feedback==='last'?'Эталоны после последней попытки':'Эталоны скрыты'}</p>
 {student&&data.current_attempt<data.max_attempts&&(review||expired)&&(!data.attempt_no||data.attempt_no===data.current_attempt)&&<button className="button" disabled={action.busy} onClick={()=>{if(confirm('Начать новую попытку? Её таймер запустится заново.'))void action.run(async()=>{await api('/works/'+data.id+'/retry','POST',{attempt:data.current_attempt});onUpdate(true)})}}>Новая попытка</button>}
 {waiting&&<section className="card form"><h2>На работу отведено {data.minutes} мин.</h2><p>Таймер запустится после нажатия кнопки. Перезагрузка страницы его не сбросит.</p><button className="button primary" disabled={action.busy} onClick={()=>void action.run(async()=>{await api('/works/'+data.id+'/start','POST',{attempt:data.current_attempt});onUpdate()})}>Начать работу</button></section>}
 {student&&!review&&remaining!==null&&<div className={'exam-clock '+(remaining<60?'urgent':'')}><span>{expired?'Время истекло':'Осталось'}</span><strong>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</strong></div>}
 {data.instructions&&<details className="work-brief" open><summary>Перед началом</summary><RichText text={data.instructions}/></details>}
 {review&&<p className="notice" role="status">{data.pending?'Ожидает ручной проверки. Предварительно':'Результат'}: {data.score} / {data.total} баллов</p>}
 {review&&<AttemptComment role={role} workId={data.id} attempt={data.attempt_no??data.current_attempt} value={data.teacher_comment??''} onSaved={()=>onUpdate()}/>}
 <form className="form" onSubmit={e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget);
  void action.run(async()=>{
   if(student&&!review&&!expired){
    await api('/works/'+data.id+'/submit','POST',{attempt:data.current_attempt,answers:data.tasks.map((_,i)=>draft[i]??'')});
    try{localStorage.removeItem(storageKey)}catch{}
   }else if(!student&&review&&hasManual){
    await api('/teacher/works/'+data.id+'/review?attempt='+(data.attempt_no??data.current_attempt),'PUT',{points:data.tasks.map((_,i)=>Number(f.get('points'+i)))});
   }else return;
   onUpdate();
  });
 }}>
 {data.tasks.map((t,i)=><article className="card question" key={t.id}>
 <div className="row"><span className="question-number">{String(i+1).padStart(2,'0')}</span><h2>№ {t.number} · {t.title}</h2><span className="pill">{t.format==='extended'&&review?(data.pending?'Ручная проверка':(data.manual_points?.[i]??0)+' / '+t.points):review?(data.marks?.[i]?'Верно':'Ошибка'):t.points+' балл.'}</span></div>
 <RichText text={t.prompt} media={t.media}/>
 {student&&!review&&<label>Ответ {i+1}{t.format==='extended'?<textarea maxLength={5000} readOnly={expired} value={draft[i]??''} onChange={e=>setAnswer(i,e.target.value)}/>:<input maxLength={2000} autoComplete="off" placeholder={t.format==='sequence'?'Например: 12; 34; 56':undefined} readOnly={expired} value={draft[i]??''} onChange={e=>setAnswer(i,e.target.value)}/>}</label>}
 {review&&<div><b>Ответ ученика</b><RichText text={data.answers?.[i]||'—'}/></div>}
 {t.answer&&<p className="muted">Эталон: {t.answer}</p>}
 {t.solution&&<details><summary>Решение и критерии</summary><RichText text={t.solution}/></details>}
 {!student&&review&&t.format==='extended'&&<label>Баллы за задание {i+1}<input type="number" name={'points'+i} min="0" max={t.points} defaultValue={data.manual_points?.[i]} required /></label>}
 </article>)}
 <ErrorLine message={action.error}/>
 {student&&!review&&!waiting&&<button className="button primary" disabled={action.busy||expired}>Сдать работу</button>}
 {!student&&review&&hasManual&&<button className="button primary" disabled={action.busy}>Сохранить баллы</button>}
 </form></>;
}

