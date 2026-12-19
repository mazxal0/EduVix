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
        <b>Рабочий день</b>
        <span className="pill">Демоверсия</span>
      </div>
      <div className="demo-tabs">
        {["Расписание", "Финансы", "Ученики"].map((v, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => set(i)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <div className="sample-row">
            <time>14:00</time>
            <div>
              <b>Кира Л.</b>
              <small>Алгебра · Прогрессии</small>
            </div>
            <b>1 500 ₽</b>
          </div>
          <div className="sample-row">
            <time>16:30</time>
            <div>
              <b>Марк А.</b>
              <small>Информатика · Графы</small>
            </div>
            <b>1 800 ₽</b>
          </div>
          <button
            className="button primary"
            onClick={() => {
              finish(true);
              set(1);
            }}
          >
            <Check size={18} />
            {done ? "К оплатам" : "Завершить занятие в 14:00"}
          </button>
        </>
      ) : tab === 1 ? (
        <>
          <h3>Кира Л.</h3>
          <div className="sample-row">
            Получено <b>{paid ? "1 500 ₽" : "0 ₽"}</b>
          </div>
          <div className="sample-row">
            {paid && !done ? "Аванс" : "Долг"}{" "}
            <b>{paid !== done ? "1 500 ₽" : "0 ₽"}</b>
          </div>
          <button className="button primary" onClick={() => pay(!paid)}>
            {paid ? "Отменить демооплату" : "Записать 1 500 ₽"}
          </button>
        </>
      ) : (
        <>
          <h3>Кира Л. · 10 класс</h3>
          <p>Алгебра · 60 минут · 1 500 ₽</p>
          <p>{done ? "Занятие проведено" : "Занятие сегодня в 14:00"}</p>
          <button className="button" onClick={() => set(0)}>
            Открыть расписание
          </button>
        </>
      )}
    </div>
  );
}
