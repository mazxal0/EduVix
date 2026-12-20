import {useState} from "react";
import plans from "../plans.json";
import {useText} from "./language";
import {api} from "./model";
import {useData,useAction,ErrorLine} from "./ui";
import {Select} from "./select";

export function Subscription(){
 const t=useText(),a=useAction(),[rev,refresh]=useState(0),[index,set]=useState(0),[months,period]=useState(1);
 const path="/subscription";
 const {data,error}=useData<{id:number;plan:string;months:number;amount:number;status:string;created_at:string}[]>(path,rev);
 const plan=plans[index],pending=data?.find(r=>r.status==="pending");
 const label=(months:number)=>months===1?t("Month"):t("Year");
 return <div className="stack" data-testid="subscription">
 <small>{t("No automatic charges. Access changes after administrator confirmation.")}</small>
 {pending?<><strong>{t("Awaiting confirmation")} · {pending.plan} · {label(pending.months)} · {pending.amount/100} ₽</strong>
 <button className="button" disabled={a.busy} onClick={()=>void a.run(async()=>{await api(path+"/"+pending.id,"DELETE",{});refresh(v=>v+1)})}>{t("Cancel request")}</button></>:data&&<>
 <Select value={String(index)} onChange={e=>set(+e.target.value)} aria-label={t("Pricing plan")}>{plans.map((p,i)=><option key={i} value={i}>{p.name}</option>)}</Select>
 <div className="atelier-row">{[1,12].map(m=><button key={m} aria-pressed={months===m} onClick={()=>period(m)}>{label(m)}</button>)}</div>
 <button className="button primary" disabled={a.busy} onClick={()=>void a.run(async()=>{await api(path,"POST",{plan:plan.name,months});refresh(v=>v+1)})}>{t("Request plan")} · {months===1?plan.month:plan.year} ₽</button></>}
 <ErrorLine message={a.error||error}/>
 {!!data?.length&&<details><summary>{t("Plan requests")}</summary>{data.map(r=><p key={r.id}>{new Date(r.created_at).toLocaleDateString(t("en-GB"))} · {r.plan} · {label(r.months)} · {r.amount/100} ₽ · {r.status==="approved"?t("Activated"):r.status==="pending"?t("Awaiting confirmation"):t("Cancelled")}</p>)}</details>}
 </div>
}
