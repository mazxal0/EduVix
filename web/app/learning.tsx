'use client';

import {AttemptProgress,focusTask,useAttemptDraft} from "./attempt-progress";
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
  return <div className="filters" aria-label="Subject">{[['','All subjects'],...Object.entries(subjects)].map(([key, label]) => <button className="button" key={key} aria-pressed={key === value} onClick={() => set(key)}>{label}</button>)}</div>;
}
export function WorkList({ rows, role }: { rows: Work[]; role: LearningRole }) {
  if (!rows.length) return <Empty>No assignments yet.</Empty>;
  return <div className={role === 'student' ? 'work-grid' : 'rows'}>{rows.map(w => <Link className={role === 'student' ? 'card work-card' : 'row work-row'} key={w.id+'-'+(w.attempt_no??'current')} href={'/' + role + (role === 'student' ? '/assignments/' : '/analytics/') + w.id + (w.attempt_no?'?attempt='+w.attempt_no:'')}>
    <div><SubjectBadge subject={w.subject} /><h3>{w.title}</h3><p className="muted">{role === 'teacher' ? w.student + ' · ' : ''}{w.count} {w.count===1?'task':'tasks'}{w.attempt_no?' · Attempt '+w.attempt_no:''}{w.due && ' · Due ' + day(w.due)}</p></div>
    <span className={'pill ' + (w.score !== null ? 'success' : '')}>{w.score === null ? 'Pending' : w.pending ? 'Awaiting review' : w.score + ' / ' + w.total}</span>
    <ArrowUpRight size={18} aria-hidden />
  </Link>)}</div>;
}
function Overview({ role }: { role: LearningRole }) {
  const { user } = useSession();
  const { data, error } = useData<Work[]>('/works');
  const student = role === 'student';
  const rows = data ?? [];
  const submitted = rows.filter(w => w.score !== null).length;
  return <><Heading tag={student ? 'Student dashboard' : 'Teacher dashboard'} title={student ? 'Hello, ' + user.name.split(' ')[0] + '!' : 'Overview'} action={<Link className="button primary" href={student?'/student/assignments':'/teacher/constructor'}>{student?'My assignments':'New assignment'}</Link>} />
    {error ? <ErrorLine message={error} /> : !data ? <Loading /> : <>
      <Metrics items={[[student ? 'Assigned to me' : 'Assigned', rows.length],['Submitted',submitted],['Average score',mean(rows)]]} />
      <section className={student ? 'section' : 'card section'}><h2>{student ? 'Recent assignments' : 'Recent work'}</h2><WorkList rows={rows.slice(0,4)} role={role} /></section>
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
  const list = data?.filter(t => (!filter || t.subject === filter)&&(!search||(t.title+' '+(t.topic??'')+' '+t.prompt).toLocaleLowerCase('en-GB').includes(search.toLocaleLowerCase('en-GB'))));
  return <><Heading tag="Materials" title="Task bank" action={<button className="button primary" onClick={() => { action.clear(); edit({ ...blank, subject: (filter || 'cs') as Subject }); }}><Plus size={17} aria-hidden />Add task</button>} />
  <SubjectFilter value={filter} set={setFilter} /><label className="bank-search">Search<input type="search" placeholder="Title or topic" value={search} onChange={e=>setSearch(e.target.value)}/></label><ErrorLine message={error} /><ErrorLine message={action.error} />
  {editing && <TaskEditor key={editing.id} task={editing} onCancel={()=>edit(null)} onSave={t=>{edit(null);setFilter(t.subject);refresh(v=>v+1)}} onDelete={()=>{edit(null);refresh(v=>v+1)}} />}
  {!list ? !error && <Loading /> : !list.length ? <Empty>Add your first task for this subject.</Empty> : <div className="stack">{list.map(t => <article key={t.id} className="card"><div className="row"><div><SubjectBadge subject={t.subject} /><h3>№ {t.number} · {t.title}</h3></div><button className="button" onClick={() => { action.clear(); edit(t); window.scrollTo(0,0); }}>Edit</button></div><p className="task-meta">{t.topic}{t.demo_key?' · Demo':''} · {t.points} pt. · ≈ {t.estimate??5} min.</p><details><summary>Question and answer</summary><RichText text={t.prompt} media={t.media} /><p className="muted">Answer {t.answer||'Manual grading'}</p></details></article>)}</div>}
  </>;
}
function Students() {
  const { data, error } = useData<Student[]>('/teacher/students');
  return <><Heading tag="Group" title="Students" /><InvitePanel /><ErrorLine message={error} />
  {!data ? !error && <Loading /> : !data.length ? <Empty>Share an invitation to add students.</Empty> : <div className="card">{data.map(s => <Link className="row work-row" key={s.id} href={'/teacher/analytics?student=' + s.id}><div><h3>{s.name}</h3><p className="muted">{s.email} · Submitted {s.completed} of {s.assigned}</p></div><span className="pill success">{s.average === null ? '—' : s.average + '%'}</span><ArrowUpRight size={18} aria-hidden /></Link>)}</div>}</>;
}
function Assignments() {
  const [filter, setFilter] = useState('');
  const { data, error } = useData<Work[]>('/works');
  return <><Heading tag="My studies" title="My assignments" /><SubjectFilter value={filter} set={setFilter} /><ErrorLine message={error} />{data ? <WorkList rows={data.filter(w => !filter || w.subject === filter)} role="student" /> : !error && <Loading />}</>;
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
  return <><Heading tag="Results" title={teacher ? 'Analytics' : 'My progress'} /><SubjectFilter value={filter} set={setFilter} />
    {teacher && <label className="filter-select">Student<Select value={student} onChange={e => setStudent(e.target.value)}><option value="">All students</option>{group.data?.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</Select></label>}
    <ErrorLine message={error || group.error} />{data ? <>
      <Metrics items={[[teacher ? 'Filtered attempts' : 'My attempts',data.length],['Submitted',done.length],['Average score',mean(data)]]} />
      <ProgressCharts rows={data}/>
      <div className="card subject-summary"><h2>By subject</h2>{Object.entries(subjects).filter(([key]) => !filter || key === filter).map(([key, label]) => {
        const result = mean(done.filter(w => w.subject === key));
        return <div key={key}><div className="row"><span>{label}</span><strong>{result}</strong></div><div className="track"><div style={{width: result === '—' ? '0%' : result}} /></div></div>;
      })}</div>
      <section className={teacher ? 'card section' : 'section'}><h2>Submissions</h2><WorkList rows={done} role={role} /></section>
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
 return <>{role==='teacher'&&<AttemptSettings key={data.max_attempts+data.feedback} path={'/teacher/works/'+id+'/settings'} maxAttempts={data.max_attempts} feedback={data.feedback} onSaved={()=>refresh(v=>v+1)}/>}<div className="attempt-toolbar"><label>View attempt<Select aria-label="View attempt" value={selected} onChange={e=>select(e.target.value)}><option value="">Current attempt · {data.current_attempt} / {data.max_attempts}</option>{history.data?.map(a=><option value={a.attempt_no} key={a.attempt_no}>Attempt {a.attempt_no} · {a.score} / {a.total}{a.pending?' · Awaiting review':''}</option>)}</Select></label></div><ErrorLine message={history.error}/><WorkContent key={data.id+'-'+(data.attempt_no??data.current_attempt)+'-'+(data.score!==null)} data={data} role={role} onUpdate={reset=>{if(reset)select('');refresh(v=>v+1)}}/></>;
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
 const {answers:draft,missing,update:setAnswer,clear,storageFailed}=useAttemptDraft(storageKey,data.tasks.length,student&&!review);
 useEffect(()=>{
  if(!student||review||!data.ends_at)return;
  const timer=setInterval(()=>setNow(Date.now()),250);
  return ()=>clearInterval(timer);
 },[student,review,data.ends_at]);

 return <><Link className="back" href={student?'/student/assignments':'/teacher/analytics'}>← Back to assignments</Link><Heading tag={subjects[data.subject]} title={data.title} subtitle={(student?'Independent practice':'Student: '+data.student)+(data.due?' · Due '+day(data.due):'')} />
 <p className="muted">Attempt {data.attempt_no??data.current_attempt} of {data.max_attempts} · {data.feedback==='each'?'Solutions after submission':data.feedback==='last'?'Solutions after last attempt':'Solutions hidden'}</p>
 {student&&data.current_attempt<data.max_attempts&&(review||expired)&&(!data.attempt_no||data.attempt_no===data.current_attempt)&&<button className="button" disabled={action.busy} onClick={()=>{if(confirm('Start a new attempt? The timer will restart.'))void action.run(async()=>{await api('/works/'+data.id+'/retry','POST',{attempt:data.current_attempt});onUpdate(true)})}}>New attempt</button>}
 {waiting&&<section className="card form"><h2>Time limit {data.minutes} min.</h2><p>The timer starts when you press the button. Refreshing will not reset it.</p><button className="button primary" disabled={action.busy} onClick={()=>void action.run(async()=>{await api('/works/'+data.id+'/start','POST',{attempt:data.current_attempt});onUpdate()})}>Get started</button></section>}
 {student&&!review&&remaining!==null&&<div className={'exam-clock '+(remaining<60?'urgent':'')}><span>{expired?'Time is up':'Remaining'}</span><strong>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</strong></div>}
 {data.instructions&&<details className="work-brief" open><summary>Before you start</summary><RichText text={data.instructions}/></details>}
 {student&&!waiting&&!expired&&!review&&<AttemptProgress count={data.tasks.length} missing={missing} storageFailed={storageFailed}/>}
 {review&&<p className="notice" role="status">{data.pending?'Awaiting review. Provisional score':'Result'}: {data.score} / {data.total} points</p>}
 {review&&<AttemptComment role={role} workId={data.id} attempt={data.attempt_no??data.current_attempt} value={data.teacher_comment??''} onSaved={()=>onUpdate()}/>}
 <form className="form" onSubmit={e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget);
  void action.run(async()=>{
   if(student&&!review&&!expired&&!waiting){
    if(missing.length&&!confirm(`You have ${missing.length} unanswered ${missing.length===1?'task':'tasks'}. Submit anyway? Cancel to review the first blank.`)){
      focusTask(missing[0]);
      return;
    }
    await api('/works/'+data.id+'/submit','POST',{attempt:data.current_attempt,answers:data.tasks.map((_,i)=>draft[i]??'')});
    clear();
   }else if(!student&&review&&hasManual){
    await api('/teacher/works/'+data.id+'/review?attempt='+(data.attempt_no??data.current_attempt),'PUT',{points:data.tasks.map((_,i)=>Number(f.get('points'+i)))});
   }else return;
   onUpdate();
  });
 }}>
 {data.tasks.map((t,i)=><article className="card question" id={"task-"+i} style={{scrollMarginTop:80}} key={t.id}>
 <div className="row"><span className="question-number">{String(i+1).padStart(2,'0')}</span><h2>№ {t.number} · {t.title}</h2><span className="pill">{t.format==='extended'&&review?(data.pending?'Manual grading':(data.manual_points?.[i]??0)+' / '+t.points):review?(data.marks?.[i]?'Correct':'Incorrect'):t.points+(t.points===1?' point':' points')}</span></div>
 <RichText text={t.prompt} media={t.media}/>
 {student&&!waiting&&!review&&<label>Answer {i+1}{t.format==='extended'?<textarea maxLength={5000} readOnly={expired} value={draft[i]??''} onChange={e=>setAnswer(i,e.target.value)}/>:<input maxLength={2000} autoComplete="off" placeholder={t.format==='sequence'?'For example: 12; 34; 56':undefined} readOnly={expired} value={draft[i]??''} onChange={e=>setAnswer(i,e.target.value)}/>}</label>}
 {review&&<div><b>Student answer</b><RichText text={data.answers?.[i]||'—'}/></div>}
 {t.answer&&<p className="muted">Expected answer: {t.answer}</p>}
 {t.solution&&<details><summary>Solution and criteria</summary><RichText text={t.solution}/></details>}
 {!student&&review&&t.format==='extended'&&<label>Task score {i+1}<input type="number" name={'points'+i} min="0" max={t.points} defaultValue={data.manual_points?.[i]} required /></label>}
 </article>)}
 <ErrorLine message={action.error}/>
 {student&&!review&&!waiting&&<button className="button primary" disabled={action.busy||expired}>Submit assignment</button>}
 {!student&&review&&hasManual&&<button className="button primary" disabled={action.busy}>Save scores</button>}
 </form></>;
}

