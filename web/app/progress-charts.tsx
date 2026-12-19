'use client';
import {useText} from "./language";
import {Select} from "./select";
import {useMemo,useState} from 'react';
import {day} from './model';
import type {Work} from './model';

const dateKey=(date:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
export function ProgressCharts({rows}:{rows:Work[]}){
 const tr=useText();
 const [days,setDays]=useState(30);
 const series=useMemo(()=>{
  const end=dateKey(new Date());
  const anchor=new Date(end+'T12:00:00Z');
  const buckets=new Map<string,{date:string;count:number;values:number[]}>();
  for(let i=days-1;i>=0;i--){const date=new Date(anchor);date.setUTCDate(date.getUTCDate()-i);const key=dateKey(date);buckets.set(key,{date:key,count:0,values:[]});}
  for(const row of rows){
   if(!row.submitted_at)continue;
   const bucket=buckets.get(dateKey(new Date(row.submitted_at)));
   if(!bucket)continue;
   bucket.count++;
   if(!row.pending&&row.total&&row.score!==null)bucket.values.push(row.score*100/row.total);
  }
  return [...buckets.values()].map(b=>({...b,average:b.values.length?Math.round(b.values.reduce((a,v)=>a+v,0)/b.values.length):null}));
 },[rows,days]);
 const width=640,height=210,left=36,right=16,top=16,bottom=34;
 const x=(i:number)=>left+(width-left-right)*(i+.5)/series.length;
 const y=(value:number)=>height-bottom-(height-top-bottom)*value/100;
 const max=Math.max(1,...series.map(d=>d.count));
 const points=series.flatMap((d,i)=>d.average===null?[]:[x(i)+','+y(d.average)]);
 const hasResults=series.some(d=>d.average!==null);
 const ticks=[0,Math.floor((series.length-1)/2),series.length-1];
 return <section className="section"><div className="row charts-heading"><h2>{tr("Daily trends")}</h2><label>{tr("Period")}<Select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>{tr("7 days")}</option><option value={30}>{tr("30 days")}</option><option value={90}>{tr("90 days")}</option></Select></label></div><p className="chart-note">{tr("Moscow time · averages exclude provisional scores")}</p>
 <div className="charts-grid"><article className="card"><h3>{tr("Result, %")}</h3><svg viewBox={'0 0 '+width+' '+height} role="img" aria-label={tr("Daily average score")}>
 {[0,50,100].map(v=><g key={v}><line x1={left} x2={width-right} y1={y(v)} y2={y(v)} stroke="var(--line)"/><text x={left-8} y={y(v)+4} textAnchor="end">{v}</text></g>)}
 {hasResults&&<polyline points={points.join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5"/>}
 {series.map((d,i)=>d.average!==null&&<circle key={d.date} cx={x(i)} cy={y(d.average)} r={4} fill="var(--accent)" tabIndex={0} aria-label={day(d.date)+': '+d.average+'%'}><title>{day(d.date)} · {d.average}% · {d.values.length} graded.</title></circle>)}
 {ticks.map(i=><text key={i} x={x(i)} y={height-8} textAnchor="middle">{day(series[i].date)}</text>)}
 </svg>{!hasResults&&<p className="muted">{tr("No graded attempts in this period.")}</p>}</article>
 <article className="card"><h3>{tr("Submissions")}</h3><svg viewBox={'0 0 '+width+' '+height} role="img" aria-label={tr("Daily submissions")}>
 {[0,max].map(v=><g key={v}><line x1={left} x2={width-right} y1={y(v*100/max)} y2={y(v*100/max)} stroke="var(--line)"/><text x={left-8} y={y(v*100/max)+4} textAnchor="end">{v}</text></g>)}
 {series.map((d,i)=><rect key={d.date} x={x(i)-(width-left-right)/series.length*.33} y={y(d.count*100/max)} width={(width-left-right)/series.length*.66} height={y(0)-y(d.count*100/max)} fill="var(--accent)" tabIndex={d.count?0:undefined} aria-label={day(d.date)+': '+d.count+(" " + tr("submissions"))}><title>{day(d.date)} · {d.count} {tr("submissions")}</title></rect>)}
 {ticks.map(i=><text key={i} x={x(i)} y={height-8} textAnchor="middle">{day(series[i].date)}</text>)}
 </svg></article></div>
 <details className="daily-table"><summary>{tr("Daily chart data")}</summary><div className="table-scroll"><table><thead><tr><th>{tr("Date")}</th><th>{tr("Submitted")}</th><th>{tr("Reviewed")}</th><th>{tr("Average score")}</th></tr></thead><tbody>{series.map(d=><tr key={d.date}><td>{day(d.date)}</td><td>{d.count}</td><td>{d.values.length}</td><td>{d.average===null?'—':d.average+'%'}</td></tr>)}</tbody></table></div></details></section>;
}

