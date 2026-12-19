'use client';
import {Select} from "./select";
import katex from 'katex';
import {useState} from 'react';
import {api,subjects} from './model';
import type {Format,Subject,Task} from './model';
import {ErrorLine,useAction} from './ui';

export const formats:Record<Format,string>={short:'Короткий ответ',sequence:'Последовательность ответов',extended:'Развёрнутое решение'};
export function RichText({text,media=[]}:{text:string;media?:string[]}){
 const parts=text.split(/(\[\[фото:\d+\]\]|\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g);
 const used=new Set<number>();
 const picture=(key:string,index:number)=><figure key={index} className="task-image">{/* Images are served via the authenticated API. */}<img src={'/api/media/'+key} alt={'Иллюстрация к заданию '+(media.indexOf(key)+1)} loading="lazy" /></figure>;
 return <div className="prompt rich">{parts.map((part,i)=>{
  const image=/^\[\[фото:(\d+)\]\]$/.exec(part);
  if(image){const n=Number(image[1])-1;if(!media[n])return part;used.add(n);return picture(media[n],i);}
  if(i%2===0)return part;
  const display=part.startsWith('$$')||part.startsWith('\\[');
  const size=display||part.startsWith('\\(')?2:1;
  return <span key={i} dangerouslySetInnerHTML={{__html:katex.renderToString(part.slice(size,-size),{displayMode:display,throwOnError:false,trust:false,maxExpand:100,maxSize:12})}} />;
 })}{media.map((key,i)=>used.has(i)?null:picture(key,parts.length+i))}</div>;
}

export function TaskEditor({task,onSave,onCancel,onDelete}:{task:Task;onSave:(task:Task)=>void;onCancel:()=>void;onDelete:()=>void}){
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
 <h2>{draft.id?'Редактировать задание':'Новое задание'}</h2>
 <div className="editor-layout"><div className="form">
 <div className="pair"><label>Предмет<Select value={draft.subject} onChange={e=>update({subject:e.target.value as Subject})}>{Object.entries(subjects).map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label><label>Номер<input type="number" min="1" max="99" required value={draft.number||''} onChange={e=>update({number:Number(e.target.value)})} /></label></div>
 <div className="pair"><label>Формат<Select value={format} onChange={e=>update({format:e.target.value as Format})}>{Object.entries(formats).map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label><label>Баллы<input type="number" min="1" max="10" required value={draft.points||''} onChange={e=>update({points:Number(e.target.value)})} /></label></div>
 <div className="pair"><label>Тема<input maxLength={80} value={draft.topic??''} onChange={e=>update({topic:e.target.value})}/></label><label>Сложность<Select value={draft.difficulty??'basic'} onChange={e=>update({difficulty:e.target.value as Task['difficulty']})}><option value="basic">Базовый</option><option value="medium">Средний</option><option value="hard">Повышенный</option></Select></label></div>
 <div className="pair"><label>Ориентир, мин.<input type="number" min="1" max="120" value={draft.estimate??5} required onChange={e=>update({estimate:Number(e.target.value)})}/></label><label>Сравнение ответа<Select value={draft.comparison??'auto'} onChange={e=>update({comparison:e.target.value as Task['comparison']})}><option value="auto">Числа и текст</option><option value="exact">Точная запись</option></Select></label></div>
 <details className="draft-box"><summary>Подготовить черновик с DeepSeek</summary><div className="form"><label>Тема и ограничения<input value={topic} maxLength={250} placeholder="Например, вероятность двух независимых событий" onChange={e=>setTopic(e.target.value)} /></label><button className="button" type="button" disabled={action.busy||!topic.trim()} onClick={()=>{
  if((draft.title||draft.prompt)&&!confirm('Заменить текст, ответ и решение черновиком DeepSeek?'))return;
  void action.run(async()=>{const t=await api<Task>('/teacher/generate','POST',{topic,subject:draft.subject,number:draft.number,format});update({title:t.title,prompt:t.prompt,answer:t.answer,solution:t.solution});markGenerated(true)});
 }}>Сгенерировать черновик</button>{generated&&<p className="muted">Проверьте условие, решение и баллы перед сохранением.</p>}</div></details>
 <label>Название<input required maxLength={100} value={draft.title} onChange={e=>update({title:e.target.value})} /></label>
 <label>Условие · LaTeX<textarea required maxLength={5000} value={draft.prompt} onChange={e=>update({prompt:e.target.value})} /></label>
 <p className="muted"><code>$x^2$</code> в строке, <code>$$x^2$$</code> отдельным блоком. Вставьте <code>[[фото:1]]</code> в нужное место или оставьте фото под условием.</p>
 <label>Добавить фото<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={action.busy||(draft.media?.length??0)>=12} onChange={e=>{
  const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;
  const body=new FormData();body.set('image',file);
  void action.run(async()=>{const {id}=await api<{id:string}>('/teacher/media','POST',body);set(t=>({...t,media:[...(t.media??[]),id]}))});
 }} /></label>
 {(draft.media??[]).map((key,i)=><div key={key} className="row"><code>{'[[фото:'+(i+1)+']]'}</code><button className="button" type="button" onClick={()=>update({media:draft.media?.filter(k=>k!==key)})}>Убрать фото {i+1}</button></div>)}
 <label>{format==='extended'?'Эталон (необязательно)':'Эталонный ответ'}<textarea required={format!=='extended'} maxLength={2000} value={draft.answer??''} onChange={e=>update({answer:e.target.value})} /></label>
 <p className="muted">{format==='sequence'?'Разделяйте поля точкой с запятой. Допустимые последовательности — с новой строки.':format==='extended'?'Учитель выставит баллы после сдачи.':'Если допустимо несколько ответов, укажите каждый с новой строки.'}</p>
 <label>Решение или критерии · LaTeX<textarea maxLength={5000} value={draft.solution??''} onChange={e=>update({solution:e.target.value})} /></label>
 </div><aside className="preview-paper"><div className="eyebrow">Предпросмотр · № {draft.number}</div><h2>{draft.title||'Название задания'}</h2><RichText text={draft.prompt||'Здесь появится условие.'} media={draft.media} />{draft.solution&&<details><summary>Решение</summary><RichText text={draft.solution} /></details>}</aside></div>
 <ErrorLine message={action.error} />
 <div className="actions"><button className="button primary" disabled={action.busy}>Сохранить задание</button><button className="button" type="button" onClick={onCancel}>Отмена</button>{draft.id>0&&<button className="button danger" type="button" disabled={action.busy} onClick={()=>{if(confirm('Удалить задание из банка?'))void action.run(async()=>{await api('/teacher/tasks/'+draft.id,'DELETE');onDelete()})}}>Удалить</button>}</div>
 </form>;
}

