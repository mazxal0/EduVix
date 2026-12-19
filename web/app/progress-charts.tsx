'use client';
import {Select} from "./select";
import {useMemo,useState} from 'react';
import {day} from './model';
import type {Work} from './model';

const dateKey=(date:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
export function ProgressCharts({rows}:{rows:Work[]}){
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
 return <section className="section"><div className="row charts-heading"><h2>Изменения по дням</h2><label>Период<Select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>7 дней</option><option value={30}>30 дней</option><option value={90}>90 дней</option></Select></label></div><p className="chart-note">По московскому времени · предварительные оценки не входят в среднее</p>
 <div className="charts-grid"><article className="card"><h3>Результат, %</h3><svg viewBox={'0 0 '+width+' '+height} role="img" aria-label="Изменение среднего результата по дням">
 {[0,50,100].map(v=><g key={v}><line x1={left} x2={width-right} y1={y(v)} y2={y(v)} stroke="var(--line)"/><text x={left-8} y={y(v)+4} textAnchor="end">{v}</text></g>)}
 {hasResults&&<polyline points={points.join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5"/>}
 {series.map((d,i)=>d.average!==null&&<circle key={d.date} cx={x(i)} cy={y(d.average)} r={4} fill="var(--accent)" tabIndex={0} aria-label={day(d.date)+': '+d.average+'%'}><title>{day(d.date)} · {d.average}% · {d.values.length} провер.</title></circle>)}
 {ticks.map(i=><text key={i} x={x(i)} y={height-8} textAnchor="middle">{day(series[i].date)}</text>)}
 </svg>{!hasResults&&<p className="muted">За этот период нет проверенных попыток.</p>}</article>
 <article className="card"><h3>Количество сдач</h3><svg viewBox={'0 0 '+width+' '+height} role="img" aria-label="Количество сданных попыток по дням">
 {[0,max].map(v=><g key={v}><line x1={left} x2={width-right} y1={y(v*100/max)} y2={y(v*100/max)} stroke="var(--line)"/><text x={left-8} y={y(v*100/max)+4} textAnchor="end">{v}</text></g>)}
 {series.map((d,i)=><rect key={d.date} x={x(i)-(width-left-right)/series.length*.33} y={y(d.count*100/max)} width={(width-left-right)/series.length*.66} height={y(0)-y(d.count*100/max)} fill="var(--accent)" tabIndex={d.count?0:undefined} aria-label={day(d.date)+': '+d.count+' сдач'}><title>{day(d.date)} · {d.count} сдач</title></rect>)}
 {ticks.map(i=><text key={i} x={x(i)} y={height-8} textAnchor="middle">{day(series[i].date)}</text>)}
 </svg></article></div>
 <details className="daily-table"><summary>Данные графиков по дням</summary><div className="table-scroll"><table><thead><tr><th>Дата</th><th>Сдано</th><th>Проверено</th><th>Средний результат</th></tr></thead><tbody>{series.map(d=><tr key={d.date}><td>{day(d.date)}</td><td>{d.count}</td><td>{d.values.length}</td><td>{d.average===null?'—':d.average+'%'}</td></tr>)}</tbody></table></div></details></section>;
}

