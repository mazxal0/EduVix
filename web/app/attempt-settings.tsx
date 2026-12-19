'use client';
import {useText} from "./language";
import {Select} from "./select";
import {useState} from 'react';
import {api} from './model';
import {ErrorLine,useAction} from './ui';
export function AttemptSettings({path,maxAttempts,feedback,onSaved}:{path:string;maxAttempts:number;feedback:string;onSaved:()=>void}){
 const tr=useText();
 const action=useAction();
 const [saved,setSaved]=useState(false);
 return <details className="attempt-settings"><summary>{tr("Attempts and solutions")}</summary><form className="form" onSubmit={e=>{
  e.preventDefault();const fields=new FormData(e.currentTarget);setSaved(false);
  void action.run(async()=>{await api(path,'PUT',{maxAttempts:Number(fields.get('limit')),feedback:fields.get('feedback')});setSaved(true);onSaved()});
 }}><div className="pair"><label>{tr("Allowed attempts")}<input name="limit" type="number" min="1" max="10" defaultValue={maxAttempts} required/></label><label>{tr("Show solutions")}<Select name="feedback" defaultValue={feedback}><option value="each">{tr("After each submission")}</option><option value="last">{tr("After final attempt")}</option><option value="never">{tr("Hide solutions")}</option></Select></label></div><p className="muted">{tr("Changes apply to this assignment and its participants. Existing attempts are preserved.")}</p><ErrorLine message={action.error}/>{saved&&<p role="status">{tr("Settings saved")}</p>}<button className="button" disabled={action.busy}>{tr("Save settings")}</button></form></details>;
}

