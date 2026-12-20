'use client';
import type {Translator} from "./messages";
import {useText} from "./language";
import {Select} from "./select";
import katex from 'katex';
import {useState,useRef} from 'react';
import {api,subjects} from './model';
import type {Format,Subject,Task} from './model';
import {ErrorLine,useAction} from './ui';

export const formats = (tr: Translator):Record<Format,string> => ({short:tr("Short answer"),sequence:tr("Answer sequence"),extended:tr("Extended answer")});
export function RichText({text,media=[]}:{text:string;media?:string[]}){
 const tr=useText();
 const parts=text.split(/(\[\[photo:\d+\]\]|\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g);
 const used=new Set<number>();
 const picture=(key:string,index:number)=><figure key={index} className="task-image">{/* Images are served via the authenticated API. */}<img src={'/api/media/'+key} alt={(tr("Task illustration") + " ")+(media.indexOf(key)+1)} loading="lazy" /></figure>;
 return <div className="prompt rich">{parts.map((part,i)=>{
  const image=/^\[\[photo:(\d+)\]\]$/.exec(part);
  if(image){const n=Number(image[1])-1;if(!media[n])return part;used.add(n);return picture(media[n],i);}
  if(i%2===0)return part;
  const display=part.startsWith('$$')||part.startsWith('\\[');
  const size=display||part.startsWith('\\(')?2:1;
  return <span key={i} dangerouslySetInnerHTML={{__html:katex.renderToString(part.slice(size,-size),{displayMode:display,throwOnError:false,trust:false,maxExpand:100,maxSize:12})}} />;
 })}{media.map((key,i)=>used.has(i)?null:picture(key,parts.length+i))}</div>;
}

export function TaskEditor({task,onSave,onCancel,onDelete}:{task:Task;onSave:(task:Task)=>void;onCancel:()=>void;onDelete:()=>void}){
 const tr=useText();
 const question=useRef<HTMLTextAreaElement>(null);
 const [draft,set]=useState<Task>(task);
 const [topic,setTopic]=useState('');
 const [generated,markGenerated]=useState(false);
 const action=useAction();
 const format=draft.format??'short';
 const update=(fields:Partial<Task>)=>set(t=>({...t,...fields}));
 return <form className="card form editor task-editor" onSubmit={e=>{
  e.preventDefault();
  void action.run(async()=>{await api('/teacher/tasks'+(draft.id?'/'+draft.id:''),draft.id?'PUT':'POST',draft);onSave(draft)});
 }}>
 <h2>{draft.id?tr("Edit task"):tr("New task")}</h2>
 <div className="editor-layout"><div className="form">
 <div className="pair"><label>{tr("Subject")}<Select value={draft.subject} onChange={e=>update({subject:e.target.value as Subject})}>{Object.entries(subjects(tr)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label><label>{tr("Number")}<input type="number" min="1" max="99" required value={draft.number||''} onChange={e=>update({number:Number(e.target.value)})} /></label></div>
 <div className="pair"><label>{tr("Format")}<Select value={format} onChange={e=>update({format:e.target.value as Format})}>{Object.entries(formats(tr)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label><label>{tr("Points")}<input type="number" min="1" max="10" required value={draft.points||''} onChange={e=>update({points:Number(e.target.value)})} /></label></div>
 <div className="pair"><label>{tr("Topic")}<input maxLength={80} value={draft.topic??''} onChange={e=>update({topic:e.target.value})}/></label><label>{tr("Difficulty")}<Select value={draft.difficulty??'basic'} onChange={e=>update({difficulty:e.target.value as Task['difficulty']})}><option value="basic">{tr("Basic")}</option><option value="medium">{tr("Intermediate")}</option><option value="hard">{tr("Advanced")}</option></Select></label></div>
 <div className="pair"><label>{tr("Estimate, min.")}<input type="number" min="1" max="120" value={draft.estimate??5} required onChange={e=>update({estimate:Number(e.target.value)})}/></label><label>{tr("Answer matching")}<Select value={draft.comparison??'auto'} onChange={e=>update({comparison:e.target.value as Task['comparison']})}><option value="auto">{tr("Numbers and text")}</option><option value="exact">{tr("Exact match")}</option></Select></label></div>
 <details className="draft-box"><summary>{tr("Draft with DeepSeek")}</summary><div className="form"><label>{tr("Topic and constraints")}<input value={topic} maxLength={250} placeholder={tr("For example, probability of two independent events")} onChange={e=>setTopic(e.target.value)} /></label><button className="button" type="button" disabled={action.busy||!topic.trim()} onClick={()=>{
  if((draft.title||draft.prompt)&&!confirm(tr("Replace question, answer and solution with draft DeepSeek?")))return;
  void action.run(async()=>{const t=await api<Task>('/teacher/generate','POST',{topic,subject:draft.subject,number:draft.number,format});update({title:t.title,prompt:t.prompt,answer:t.answer,solution:t.solution});markGenerated(true)});
 }}>{tr("Generate draft")}</button>{generated&&<p className="muted">{tr("Review the question, solution and points before saving.")}</p>}</div></details>
 <label>{tr("Title")}<input required maxLength={100} value={draft.title} onChange={e=>update({title:e.target.value})} /></label>
 <label>{tr("Question · LaTeX")}<textarea ref={question} rows={6} required maxLength={5000} value={draft.prompt} onChange={e=>update({prompt:e.target.value})} /></label>
 <div className="formula-strip">{[["x²","$","^2$"],["√x","$\\sqrt{","}$"],["a/b","$\\frac{","}{b}$"],["∑","$\\sum_{i=1}^{n} ","$"],["π","$\\pi","$"]].map(([label,left,right])=><button type="button" key={label} onClick={()=>{
 const el=question.current!; const a=el.selectionStart,b=el.selectionEnd;
 const middle=label==="π"?"":el.value.slice(a,b)||"x";
 const prompt=el.value.slice(0,a)+left+middle+right+el.value.slice(b);
 if(prompt.length>5000)return;
 update({prompt}); requestAnimationFrame(()=>{el.focus();el.setSelectionRange(a+left.length,a+left.length+middle.length)});
 }}>{label}</button>)}</div>
 <label>{tr("Add photo")}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={action.busy||(draft.media?.length??0)>=12} onChange={e=>{
  const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;
  const body=new FormData();body.set('image',file);
  void action.run(async()=>{const {id}=await api<{id:string}>('/teacher/media','POST',body);set(t=>({...t,media:[...(t.media??[]),id]}))});
 }} /></label>
 {(draft.media??[]).map((key,i)=><div key={key} className="row"><code>{'[[photo:'+(i+1)+']]'}</code><button className="button" type="button" onClick={()=>update({media:draft.media?.filter(k=>k!==key)})}>{tr("Remove photo")} {i+1}</button></div>)}
 <label>{format==='extended'?tr("Expected answer (optional)"):tr("Expected answer")}<textarea required={format!=='extended'} maxLength={2000} value={draft.answer??''} onChange={e=>update({answer:e.target.value})} /></label>
 <p className="muted">{format==='sequence'?tr("Separate fields with semicolons. Put each accepted sequence on a new line."):format==='extended'?tr("Your teacher will grade this after submission."):tr("Enter each accepted answer on a new line.")}</p>
 <label>{tr("Solution or criteria · LaTeX")}<textarea maxLength={5000} value={draft.solution??''} onChange={e=>update({solution:e.target.value})} /></label>
 </div><aside className="preview-paper"><div className="eyebrow">{tr("Preview · №")} {draft.number}</div><h2>{draft.title||tr("Task title")}</h2><RichText text={draft.prompt||tr("Question preview.")} media={draft.media} />{draft.solution&&<details><summary>{tr("Solution")}</summary><RichText text={draft.solution} /></details>}</aside></div>
 <ErrorLine message={action.error} />
 <div className="actions"><button className="button primary" disabled={action.busy}>{tr("Save task")}</button><button className="button" type="button" onClick={onCancel}>{tr("Cancel")}</button>{draft.id>0&&<button className="button danger" type="button" disabled={action.busy} onClick={()=>{if(confirm(tr("Delete task from bank?")))void action.run(async()=>{await api('/teacher/tasks/'+draft.id,'DELETE');onDelete()})}}>{tr("Delete")}</button>}</div>
 </form>;
}

