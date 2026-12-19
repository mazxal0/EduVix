"use client";
import {useText} from "./language";
import { useEffect, useState } from "react";
import { api } from "./model";
import { Check } from "lucide-react";
export function Preview() {
 const tr=useText();
  const [tab, set] = useState(0),
    [done, finish] = useState(false),
    [paid, pay] = useState(false);
  useEffect(() => {
    void api("/visit", "POST", { event: "landing_viewed" }).catch(() => {});
  }, []);
  return (
    <div id="demo" className="preview">
      <div className="row">
        <b>{tr("Tuesday, 14 May")}</b>
        <span className="folio">{tr("Live demo")}</span>
      </div>
      <div className="demo-tabs">
        {[tr("Schedule"), tr("Finances"), tr("Students")].map((v, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => set(i)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <div className="sample-row">
            <time>{done ? tr("Done") : "14:00"}</time>
            <div>
              <b>{tr("Kira L.")}</b>
              <small>{tr("Algebra · Sequences")}</small>
            </div>
            <b>{tr("1,500 ₽")}</b>
          </div>
          <div className="sample-row">
            <time>16:30</time>
            <div>
              <b>{tr("Mark A.")}</b>
              <small>{tr("Computer science · Graphs")}</small>
            </div>
            <b>{tr("1,800 ₽")}</b>
          </div>
          <button
            className="button primary"
            onClick={() => {
              finish(true);
              set(1);
            }}
          >
            <Check size={18} />
            {done ? tr("View payments") : tr("Finish lesson at 14:00")}
          </button>
        </>
      ) : tab === 1 ? (
        <>
          <h3>{tr("Kira L.")}</h3>
          <div className="sample-row">
            {tr("Received")} <b>{paid ? tr("1,500 ₽") : "0 ₽"}</b>
          </div>
          <div className="sample-row">
            {paid && !done ? tr("Credit") : tr("Due")}{" "}
            <b>{paid !== done ? tr("1,500 ₽") : "0 ₽"}</b>
          </div>
          <button className="button primary" onClick={() => pay(!paid)}>
            {paid ? tr("Undo demo payment") : tr("Record 1,500 ₽")}
          </button>
        </>
      ) : (
        <>
          <h3>{tr("Kira L. · Grade 10")}</h3>
          <p>{tr("Algebra · 60 minutes · 1,500 ₽")}</p>
          <p>{done ? tr("Lesson completed") : tr("Lesson today at 14:00")}</p>
          <button className="button" onClick={() => set(0)}>
            {tr("Open schedule")}
          </button>
        </>
      )}
    </div>
  );
}
