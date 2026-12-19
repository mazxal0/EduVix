"use client";
import { useEffect, useState } from "react";
import { api } from "./model";
import { Check } from "lucide-react";
export function Preview() {
  const [tab, set] = useState(0),
    [done, finish] = useState(false),
    [paid, pay] = useState(false);
  useEffect(() => {
    void api("/visit", "POST", { event: "landing_viewed" }).catch(() => {});
  }, []);
  return (
    <div id="demo" className="preview">
      <div className="row">
        <b>Tuesday, 14 May</b>
        <span className="folio">Live demo</span>
      </div>
      <div className="demo-tabs">
        {["Schedule", "Finances", "Students"].map((v, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => set(i)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <div className="sample-row">
            <time>{done ? "Done" : "14:00"}</time>
            <div>
              <b>Kira L.</b>
              <small>Algebra · Sequences</small>
            </div>
            <b>1,500 ₽</b>
          </div>
          <div className="sample-row">
            <time>16:30</time>
            <div>
              <b>Mark A.</b>
              <small>Computer science · Graphs</small>
            </div>
            <b>1,800 ₽</b>
          </div>
          <button
            className="button primary"
            onClick={() => {
              finish(true);
              set(1);
            }}
          >
            <Check size={18} />
            {done ? "View payments" : "Finish lesson at 14:00"}
          </button>
        </>
      ) : tab === 1 ? (
        <>
          <h3>Kira L.</h3>
          <div className="sample-row">
            Received <b>{paid ? "1,500 ₽" : "0 ₽"}</b>
          </div>
          <div className="sample-row">
            {paid && !done ? "Credit" : "Due"}{" "}
            <b>{paid !== done ? "1,500 ₽" : "0 ₽"}</b>
          </div>
          <button className="button primary" onClick={() => pay(!paid)}>
            {paid ? "Undo demo payment" : "Record 1,500 ₽"}
          </button>
        </>
      ) : (
        <>
          <h3>Kira L. · Grade 10</h3>
          <p>Algebra · 60 minutes · 1,500 ₽</p>
          <p>{done ? "Lesson completed" : "Lesson today at 14:00"}</p>
          <button className="button" onClick={() => set(0)}>
            Open schedule
          </button>
        </>
      )}
    </div>
  );
}
