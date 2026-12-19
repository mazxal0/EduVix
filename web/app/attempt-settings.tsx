'use client';
import {Select} from "./select";
import {useState} from 'react';
import {api} from './model';
import {ErrorLine,useAction} from './ui';
export function AttemptSettings({path,maxAttempts,feedback,onSaved}:{path:string;maxAttempts:number;feedback:string;onSaved:()=>void}){
 const action=useAction();
 const [saved,setSaved]=useState(false);
 return <details className="attempt-settings"><summary>Настройки попыток и ответов</summary><form className="form" onSubmit={e=>{
  e.preventDefault();const fields=new FormData(e.currentTarget);setSaved(false);
  void action.run(async()=>{await api(path,'PUT',{maxAttempts:Number(fields.get('limit')),feedback:fields.get('feedback')});setSaved(true);onSaved()});
 }}><div className="pair"><label>Количество попыток<input name="limit" type="number" min="1" max="10" defaultValue={maxAttempts} required/></label><label>Показ эталонов<Select name="feedback" defaultValue={feedback}><option value="each">После каждой сдачи</option><option value="last">После последней попытки</option><option value="never">Скрыть эталоны</option></Select></label></div><p className="muted">Изменения применятся к этой работе и её участникам. Уже начатые попытки сохранятся.</p><ErrorLine message={action.error}/>{saved&&<p role="status">Настройки сохранены</p>}<button className="button" disabled={action.busy}>Сохранить настройки</button></form></details>;
}

