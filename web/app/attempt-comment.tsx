'use client';
import {useText} from "./language";
import {useState} from 'react';
import {api} from './model';
import {ErrorLine,useAction} from './ui';
import {RichText} from './task-editor';
export function AttemptComment({role,workId,attempt,value,onSaved}:{role:'teacher'|'student';workId:number;attempt:number;value:string;onSaved:()=>void}){
 const tr=useText();
 const [comment,setComment]=useState(value);
 const [saved,setSaved]=useState(false);
 const action=useAction();
 if(role==='student')return value?<section className="teacher-feedback"><h2>{tr("Teacher feedback")}</h2><RichText text={value}/></section>:null;
 return <details className="teacher-feedback" open={!!value}><summary>{tr("Attempt feedback")}</summary><form className="form" onSubmit={e=>{e.preventDefault();void action.run(async()=>{await api('/teacher/works/'+workId+'/comment?attempt='+attempt,'PUT',{comment});setSaved(true);onSaved()})}}>
 <label>{tr("Comment")}<textarea maxLength={4000} value={comment} onChange={e=>{setSaved(false);setComment(e.target.value)}} placeholder={tr("Strengths and topics to revisit")}/></label><ErrorLine message={action.error}/>{saved&&<span role="status">{tr("Saved")}</span>}<button className="button" disabled={action.busy}>{tr("Save feedback")}</button></form></details>;
}

