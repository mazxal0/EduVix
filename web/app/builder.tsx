'use client';
import type {Translator} from "./messages";
import {noun} from "./messages";
import {useText} from "./language";
import {Select} from "./select";
import Link from 'next/link';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Check,Plus,Search,X} from 'lucide-react';
import {api,subjects} from './model';
import type {Subject,Task,Student} from './model';
import {RichText,formats} from './task-editor';
import {AttemptSettings} from './attempt-settings';
import {Empty,ErrorLine,Heading,Loading,useAction,useData,useSession} from './ui';

type Draft={subject:Subject;ids:number[];title:string;kind:'set'|'exam'|'direct';minutes:string;maxAttempts:number;feedback:'each'|'last'|'never';due:string;student:string;instructions:string};
type Published={id:number;token:string;title:string;kind:string;minutes:number;count:number;max_attempts:number;feedback:string};
const initial:Draft={subject:'cs',ids:[],title:'',kind:'set',minutes:'',maxAttempts:1,feedback:'each',due:'',student:'',instructions:''};
const levels = (tr: Translator) => ({basic:tr("Basic"),medium:tr("Intermediate"),hard:tr("Advanced")});
function restored(value:unknown):value is Draft{
 if(!value||typeof value!=='object')return false;
 const d=value as Draft;
 return ['cs','math'].includes(d.subject)&&Array.isArray(d.ids)&&d.ids.length<=50&&d.ids.every(id=>Number.isSafeInteger(id)&&id>0)&&
 ['set','exam','direct'].includes(d.kind)&&['each','last','never'].includes(d.feedback)&&Number.isInteger(d.maxAttempts)&&d.maxAttempts>=1&&d.maxAttempts<=10&&
 [d.title,d.minutes,d.due,d.student,d.instructions].every(v=>typeof v==='string'&&v.length<=2000);
}

export function Builder(){
 const tr=useText();
 const {user}=useSession();
 const [draft,setDraft]=useState<Draft>(initial);
 const [loaded,setLoaded]=useState(false);
 const [storageError,setStorageError]=useState(false);
 const [view,setView]=useState('bank');
 const [search,setSearch]=useState('');
 const [topic,setTopic]=useState('');
 const [number,setNumber]=useState('');
 const [level,setLevel]=useState('');
 const [format,setFormat]=useState('');
 const [visible,setVisible]=useState(12);
 const [version,refresh]=useState(0);
 const [sent,setSent]=useState<{id:number;token?:string}>();
 const action=useAction();
 const tasks=useData<Task[]>('/teacher/tasks');
 const students=useData<Student[]>('/teacher/students');
 const works=useData<Published[]>('/teacher/sets',version);
 const [answers,setAnswers]=useState<Record<number,string>>({});
 const [result,setResult]=useState<{marks:boolean[];score:number;total:number;manual:number}>();
 const trial=useAction();
 const preview=useRef<HTMLDialogElement>(null);
 const cacheKey='vektor-builder:'+user.id;
 useEffect(()=>{
  try{const parsed=JSON.parse(localStorage.getItem(cacheKey)??'null');if(restored(parsed))setDraft(parsed)}catch{}
  setLoaded(true);
 },[cacheKey]);
 useEffect(()=>{
  if(!loaded)return;
  try{localStorage.setItem(cacheKey,JSON.stringify(draft));setStorageError(false)}catch{setStorageError(true)}
 },[cacheKey,draft,loaded]);
 const update=(patch:Partial<Draft>)=>{setDraft(d=>({...d,...patch}));setSent(undefined)};
 const [onlyMine,mine]=useState(false);
 const all=useMemo(()=>tasks.data?.filter(t=>t.subject===draft.subject)??[],[tasks.data,draft.subject]);
 const selected=useMemo(()=>draft.ids.map(id=>all.find(t=>t.id===id)).filter((t):t is Task=>!!t),[draft.ids,all]);
 const options=useMemo(()=>all.filter(t=>(!onlyMine||!t.demo_key)&&(!topic||t.topic===topic)&&(!number||t.number===Number(number))&&(!level||t.difficulty===level)&&(!format||(t.format??'short')===format)&&(!search||(t.title+' '+t.prompt+' '+(t.topic??'')).toLocaleLowerCase(tr("en-GB")).includes(search.toLocaleLowerCase(tr("en-GB"))))),[all,topic,number,level,format,search,onlyMine]);
 const topics=[...new Set(all.map(t=>t.topic).filter((t):t is string=>!!t))].sort((a,b)=>a.localeCompare(b,'en'));
 const numbers=[...new Set(all.map(t=>t.number))].sort((a,b)=>a-b);
 const totalPoints=selected.reduce((sum,t)=>sum+t.points,0);
 const totalMinutes=selected.reduce((sum,t)=>sum+(t.estimate??5),0);
 const choose=(id:number)=>update({ids:draft.ids.includes(id)?draft.ids.filter(v=>v!==id):draft.ids.length<50?[...draft.ids,id]:draft.ids});
 const covered=new Set(selected.map(t=>t.number));
 const missing=Array.from(new Map(options.filter(t=>!covered.has(t.number)).map(t=>[t.number,t])).values())
   .sort((a,b)=>a.number-b.number).slice(0,50-selected.length);
 const addRandom=(count:number)=>{
  const available=options.filter(t=>!draft.ids.includes(t.id));
  for(let i=available.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[available[i],available[j]]=[available[j],available[i]]}
  update({ids:[...selected.map(t=>t.id),...available.slice(0,Math.min(count,50-selected.length)).map(t=>t.id)]});
 };
 const move=(id:number,before:number)=>{
  if(id===before)return;
  const ids=selected.map(t=>t.id);const from=ids.indexOf(id),to=ids.indexOf(before);
  if(from<0||to<0)return;ids.splice(from,1);ids.splice(to,0,id);update({ids});
 };
 const changeSubject=(subject:Subject)=>{
  if(subject===draft.subject)return;
  if(selected.length&&!confirm(tr("Switch subject and clear selected tasks?")))return;
  update({subject,ids:[]});setTopic('');setNumber('');setLevel('');setFormat('');setSearch('');setVisible(12);
 };
 const jump=(next:string)=>{setView(next);window.scrollTo(0,0)};

 const [filters,expand]=useState(false);
 if(!loaded)return <Loading/>;
 return <div className={'builder atelier view-'+view}><Heading title={tr("Builder")} action={<span className="draft-state">{storageError?tr("Draft in this tab only"):tr("Draft autosaved")}</span>}/>
 <div className="builder-subjects" aria-label={tr("Subject")}>{Object.entries(subjects(tr)).map(([key,label])=><button className="button" type="button" aria-pressed={key===draft.subject} key={key} onClick={()=>changeSubject(key as Subject)}>{label}<span className="subject-index">{key===draft.subject?all.length:''}</span></button>)}</div>
 <nav className="builder-steps" aria-label={tr("Builder steps")}>{[['bank',tr("Tasks")],['variant',(tr("Paper ·") + " ")+selected.length],['publish',tr("Publish")]].map(([key,label])=><button type="button" className="button" aria-pressed={view===key} key={key} onClick={()=>jump(key)}>{label}</button>)}</nav>
 <ErrorLine message={tasks.error||students.error||works.error}/>
 <div className="builder-workspace">
 <section className="builder-bank" data-panel="bank">
 <div className="bank-tools"><div className="atelier-row"><button type="button" aria-pressed={!onlyMine} onClick={()=>mine(false)}>{tr("All tasks")}</button><button type="button" aria-pressed={onlyMine} onClick={()=>mine(true)}>{tr("My tasks")}</button><Link href="/teacher/tasks"><Plus size={16}/>{tr("New task")}</Link></div><label className="search-field"><Search size={18} aria-hidden/><input type="search" aria-label={tr("Search tasks")} placeholder={tr("Topic, title or question")} value={search} onChange={e=>{setSearch(e.target.value);setVisible(12)}}/></label>
 <button className="filter-toggle" aria-expanded={filters} onClick={()=>expand(!filters)}>{tr("Filters")} { [level,topic,number,format].filter(Boolean).length||""} {filters?"−":"+"}</button>
 {filters&&<div className="bank-filters"><label>{tr("Topic")}<Select value={topic} onChange={e=>{setTopic(e.target.value);setVisible(12)}}><option value="">{tr("All topics")}</option>{topics.map(t=><option key={t}>{t}</option>)}</Select></label><label>{tr("Number")}<Select value={number} onChange={e=>{setNumber(e.target.value);setVisible(12)}}><option value="">{tr("All")}</option>{numbers.map(n=><option key={n} value={n}>№ {n}</option>)}</Select></label><label>{tr("Difficulty")}<Select value={level} onChange={e=>{setLevel(e.target.value);setVisible(12)}}><option value="">{tr("Any")}</option>{Object.entries(levels(tr)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label><label>{tr("Format")}<Select value={format} onChange={e=>{setFormat(e.target.value);setVisible(12)}}><option value="">{tr("Any")}</option>{Object.entries(formats(tr)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label></div>}
 <details className="quick-pick"><summary>{tr("Quick selection")}</summary><div className="quick-assembly"><span>{options.length} {noun(tr,"task",options.length)}</span><div className="actions"><button className="button" type="button" disabled={!options.length||selected.length>=50} onClick={()=>addRandom(5)}>{tr("+ 5 random")}</button><button className="button" type="button" disabled={!options.length||selected.length>=50} onClick={()=>addRandom(10)}>{tr("+ 10 random")}</button><button type="button" className="button" data-testid="fill-paper" disabled={!missing.length} onClick={()=>update({ids:[...selected,...missing].map(t=>t.id)})}>{tr("Fill missing numbers")} (+{missing.length})</button>{(search||topic||number||level||format)&&<button className="button" type="button" onClick={()=>{setSearch('');setTopic('');setNumber('');setLevel('');setFormat('')}}>{tr("Reset")}</button>}</div></div></details></div>
 {!tasks.data&&!tasks.error?<Loading/>:!options.length?<Empty>{all.length?tr("No matching tasks."):<>{tr("Add a task to the")} <Link href="/teacher/tasks">{tr("task bank")}</Link>.</>}</Empty>:<div className="task-catalog">{options.slice(0,visible).map(t=>{
 const checked=draft.ids.includes(t.id);
 return <article className={'catalog-task '+(checked?'is-selected':'')} key={t.id}><div className="catalog-task-head"><label className="catalog-choice"><input type="checkbox" checked={checked} disabled={selected.length>=50&&!checked} onChange={()=>choose(t.id)}/><span><span className="task-kicker">№ {t.number} · {t.topic||formats(tr)[t.format??'short']}</span><strong>{t.title}</strong></span></label><span className="catalog-points">{t.points} {tr("pt.")}</span></div><div className="task-meta"><span>{levels(tr)[t.difficulty??'basic']}</span><span>≈ {t.estimate??5} {tr("min.")}</span></div><details><summary>{tr("Question")}</summary><RichText text={t.prompt} media={t.media}/></details></article>;
 })}</div>}
 {visible<options.length&&<button className="button catalog-more" type="button" onClick={()=>setVisible(v=>v+12)}>{tr("More")} {Math.min(12,options.length-visible)} {noun(tr,"task",Math.min(12,options.length-visible))}</button>}
 </section>
 <aside className="builder-side">
 <section className="variant-panel" data-panel="variant"><div className="variant-header"><div><span className="eyebrow">{tr("My paper")}</span><h2>{selected.length} <small>{tr("/ 50 tasks")}</small></h2></div><button className="button" type="button" disabled={!selected.length} onClick={()=>{setResult(undefined);setAnswers({});preview.current?.showModal()}}>{tr("Preview")}</button></div>
 {selected.length>0&&<div className="paper-map" aria-label={tr("My paper")}>{selected.map((task,i)=><button key={task.id} data-level={task.difficulty} title={task.title} onClick={()=>{const row=document.getElementById("picked-"+task.id);row?.focus();row?.scrollIntoView({block:"nearest"})}}>№{task.number}</button>)}</div>}
 <div className="variant-totals"><div><strong>{totalPoints}</strong><span>{noun(tr,"point",totalPoints)}</span></div><div><strong>≈ {totalMinutes}</strong><span>{noun(tr,"minute",totalMinutes)}</span></div><div><strong>{new Set(selected.map(t=>t.topic).filter(Boolean)).size}</strong><span>{noun(tr,"topic",new Set(selected.map(t=>t.topic).filter(Boolean)).size)}</span></div></div>
 {draft.ids.length>selected.length&&tasks.data&&<p className="muted">{tr("Unavailable tasks removed.")}</p>}
 {selected.length?<><div className="variant-order"><button className="text-button" type="button" onClick={()=>update({ids:[...selected].sort((a,b)=>a.number-b.number).map(t=>t.id)})}>{tr("By number")}</button><button className="text-button" type="button" onClick={()=>{if(confirm(tr("Clear paper?")))update({ids:[]})}}>{tr("Clear")}</button></div><ol className="selected-tasks">{selected.map((t,i)=><li id={"picked-"+t.id} tabIndex={-1} key={t.id} draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',String(t.id));e.dataTransfer.effectAllowed='move'}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(Number(e.dataTransfer.getData('text/plain')),t.id)}}><span className="order-index">{String(i+1).padStart(2,'0')}</span><div><strong>{t.title}</strong><small>№ {t.number} · {t.points} {tr("pt.")}</small></div><div className="order-actions"><button className="icon-button" type="button" aria-label={(tr("Move up") + " ")+(i+1)} disabled={!i} onClick={()=>move(t.id,selected[i-1].id)}><ArrowUp size={15}/></button><button className="icon-button" type="button" aria-label={(tr("Move down") + " ")+(i+1)} disabled={i===selected.length-1} onClick={()=>move(t.id,selected[i+1].id)}><ArrowDown size={15}/></button><button className="icon-button" type="button" aria-label={(tr("Remove") + " ")+t.title} onClick={()=>choose(t.id)}><X size={15}/></button></div></li>)}</ol></>:<Empty>{tr("Select tasks from the bank.")}</Empty>}
 <button type="button" className="button primary mobile-next" disabled={!selected.length} onClick={()=>jump('publish')}>{tr("Continue to publish →")}</button>
 </section>
 <form className="publish-panel form" data-panel="publish" onSubmit={e=>{
 e.preventDefault();void action.run(async()=>{const result=await api<{id:number;token?:string}>('/teacher/works','POST',{...draft,student:draft.kind==='direct'?Number(draft.student):0,minutes:Number(draft.minutes),tasks:selected.map(t=>t.id)});setSent(result);refresh(v=>v+1)});
 }}>
 <div className="row"><h2>{tr("Publish")}</h2><button type="button" className="text-button" onClick={()=>jump("bank")}>← {tr("Tasks")}</button></div><label>{tr("Assignment title")}<input required maxLength={100} value={draft.title} onChange={e=>update({title:e.target.value})}/></label>
 <label>{tr("Assignment type")}<Select value={draft.kind} onChange={e=>update({kind:e.target.value as Draft['kind']})}><option value="set">{tr("Share a set")}</option><option value="exam">{tr("Share a mock exam")}</option><option value="direct">{tr("Assign to student")}</option></Select></label>
 {draft.kind==='direct'&&<label>{tr("Student")}<Select searchable name="student" value={draft.student} onChange={e=>update({student:e.target.value})} required><option value="">{tr("Select student")}</option>{students.data?.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></label>}
 {draft.kind==='direct'&&!students.data?.length&&<Link href="/teacher/students">{tr("Invite student")}</Link>}
 {totalMinutes>0&&totalMinutes<=600&&<button type="button" className="text-button" data-testid="estimate" onClick={()=>update({minutes:String(totalMinutes)})}>{tr("Use estimated time")} · {totalMinutes} {tr("min.")}</button>}
 <div className="pair"><label>{tr("Time limit, min.")}<input type="number" min={draft.kind==='exam'?1:0} max={600} required={draft.kind==='exam'} value={draft.minutes} onChange={e=>update({minutes:e.target.value})} placeholder={tr("Unlimited")}/></label><label>{tr("Attempts")}<input type="number" min="1" max="10" required value={draft.maxAttempts||''} onChange={e=>update({maxAttempts:Number(e.target.value)})}/></label></div>
 <details className="publish-advanced"><summary>{tr("Solutions, deadline and instructions")}</summary><div className="form"><label>{tr("Show solutions")}<Select value={draft.feedback} onChange={e=>update({feedback:e.target.value as Draft['feedback']})}><option value="each">{tr("After each submission")}</option><option value="last">{tr("After final attempt")}</option><option value="never">{tr("Hide solutions")}</option></Select></label><label>{tr("Due date")}<input type="date" value={draft.due} onChange={e=>update({due:e.target.value})}/></label><label>{tr("Student instructions")}<textarea maxLength={2000} value={draft.instructions} onChange={e=>update({instructions:e.target.value})} placeholder={tr("Show each step for extended answers")}/></label></div></details>
 <ErrorLine message={action.error}/>{sent&&<div className="notice" role="status">{sent.token?<>{tr("Link created.")} <Link href={'/share/'+sent.token}>{tr("Open assignment")}</Link><CopyLink path={'/share/'+sent.token}/></>:<>{tr("Assignment created.")} <Link href={'/teacher/analytics/'+sent.id}>{tr("Open assignment")}</Link></>}</div>}
 <button className="button primary" disabled={action.busy||!selected.length||draft.kind==='direct'&&!students.data?.length}>{draft.kind==='direct'?tr("Assign"):tr("Create link")}<Check size={16} aria-hidden/></button>
 </form>
 </aside></div>
 <details className="published-drawer"><summary>{tr("Published assignments ·")} {works.data?.length??0}</summary><div className="published-grid">{works.data?.map(s=><section className="card" key={s.id}><h3>{s.title}</h3><p className="task-meta">{s.kind==='exam'?tr("Mock exam"):tr("Set")} · {s.count} {noun(tr,"task",s.count)} · {s.max_attempts} {noun(tr,"attempt",s.max_attempts)}</p><div className="actions"><Link className="button" href={'/share/'+s.token}>{tr("Open")}</Link><CopyLink path={'/share/'+s.token}/></div><AttemptSettings path={'/teacher/sets/'+s.id+'/settings'} maxAttempts={s.max_attempts} feedback={s.feedback} onSaved={()=>refresh(v=>v+1)}/></section>)}</div></details>
 <dialog ref={preview} className="variant-preview" aria-label={tr("Preview paper")}><div className="row"><h2>{draft.title||tr("New paper")}</h2><button className="button" type="button" onClick={()=>preview.current?.close()}>{tr("Close")}</button></div><p className="task-meta">{subjects(tr)[draft.subject]} · {selected.length} {noun(tr,"task",selected.length)} · {totalPoints} {noun(tr,"point",totalPoints)}{draft.minutes?' · '+draft.minutes+(" " + tr("min.")):''}</p>{draft.instructions&&<RichText text={draft.instructions}/>}<div className="stack">{selected.map((t,i)=><article key={t.id} className="preview-question"><span className="task-kicker">{i+1} / № {t.number} · {t.points} {tr("pt.")}</span><h3>{t.title}</h3><RichText text={t.prompt} media={t.media}/><label>{tr("Answer")} {i+1}<input disabled={trial.busy} value={answers[t.id]??""} onChange={e=>{setResult(undefined);setAnswers({...answers,[t.id]:e.target.value})}} placeholder={formats(tr)[t.format??'short']}/></label>
 {result&&<div className="proof-mark" data-pass={result.marks[i]}><b>{t.format==="extended"?tr("Manual review"):result.marks[i]?tr("Correct"):tr("Check answer")}</b>
 {t.answer&&<pre>{t.answer}</pre>}{t.solution&&<RichText text={t.solution}/>}</div>}</article>)}</div>
 <div className="proof-bar"><button type="button" className="button primary" disabled={trial.busy} onClick={()=>void trial.run(async()=>setResult(await api<NonNullable<typeof result>>('/teacher/preview-grade','POST',{tasks:selected.map(({answer,format,comparison,points})=>({answer,format,comparison,points})),answers:selected.map(t=>answers[t.id]??'')})))}>{tr("Test grading")}</button>
 <output>{result?tr("Auto score")+" "+result.score+" / "+result.total+" · "+tr("Manual review")+" "+result.manual:Object.values(answers).filter(v=>v.trim()).length+" / "+selected.length}</output><ErrorLine message={trial.error}/></div></dialog>
 </div>;
}
function CopyLink({path}:{path:string}){
 const tr=useText();
 const [copied,setCopied]=useState(false);
 const action=useAction();
 return <><button className="button" type="button" disabled={action.busy} onClick={()=>void action.run(async()=>{await navigator.clipboard.writeText(location.origin+path);setCopied(true)})}>{copied?tr("Copied"):tr("Copy link")}</button><ErrorLine message={action.error}/></>;
}

