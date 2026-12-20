import type {Translator} from "./messages";
import {browserText} from "./messages";
export type Info = Record<string, string>;
export type Pupil = {
 remaining?:number;
  id: number;
  account: number | null;
 account_name: string|null;
 invite_until:string|null;
  name: string;
  subject: string;
  duration: number;
  rate: number;
  archived: boolean;
  info: Info;
  created_at: string;
};
export type Lesson = {
 pack?:number;
  id: number;
  pupil: number;
  subject: string;
  starts: string;
  duration: number;
  price: number;
  state: string;
  series: string;
  info: Info;
};
export type Entry = {
  id: number;
  pupil: number;
  lesson: number | null;
  kind: string;
  amount: number;
  method: string;
  note: string;
  created_at: string;
};
export type Studio = {
 media_bytes?:number;
  active: boolean;
  settings: {
    zone: string;
    subject: string;
    size: number;
    duration: number;
    rate: number;
    day_start: number;
    day_end: number;
    step: number;
    revision: number;
    trial_end: string;
    plan?: string;
    paid_until?: string;
    onboarded: boolean;
  };
  pupils: Pupil[];
  lessons: Lesson[];
  ledger: Entry[];
};
export type Panel = { type: string; lead?:number; discount?:number; p?: Pupil; l?: Lesson; date?: string };
export type Tools = {
  data: Studio;
  reload:()=>void;
  open: (panel: Panel) => void;
  send: (v: Record<string, unknown>, next?: Panel) => void;
  busy: boolean;
  error: string;
};
export const states = (tr: Translator): Info  => ({
  planned: tr("Scheduled"),
  moved: tr("Rescheduled"),
  done: tr("Completed"),
  cancelled: tr("Teacher cancellation"),
  student_cancelled: tr("Student cancellation"),
  missed: tr("Absent"),
});
export const kinds = (tr: Translator): Info  => ({
  payment: tr("Payment"),
  refund: tr("Refund"),
  charge: tr("Charge"),
  credit: tr("Adjustment +"),
  debit: tr("Adjustment −"),
});
export const methods = (tr: Translator): Info  => ({
  cash: tr("Cash"),
  transfer: tr("Transfer"),
  sbp: tr("SBP"),
  card: tr("Card"),
  other: tr("Other"),
});
export function cents(value: string) {
  const [a, b = ""] = value.trim().replace(",", ".").split(".");
  if (!/^\d{1,9}([.,]\d{1,2})?$/.test(value.trim()))
    throw Error(browserText("Enter amount in rubles, for example 1500.50"));
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
}
export const rub = (n: number) =>
  new Intl.NumberFormat(browserText("en-GB"), { maximumFractionDigits: 2 }).format(n / 100) +
  " ₽";
export const balance = (e: Entry[], id: number) =>
  e.reduce((a, b) => a + (b.pupil === id ? b.amount : 0), 0);
export const balanceLabel = (n: number) =>
  n < 0 ? (browserText("Due") + " ") + rub(-n) : n > 0 ? (browserText("Credit") + " ") + rub(n) : browserText("Settled");
export const pending = (l: Lesson) => ["moved", "planned"].includes(l.state);
export const pupil = (d: Studio, id: number) =>
  d.pupils.find((p) => p.id === id)!;
export const pad = (n: number) => String(n).padStart(2, "0");
const cache = new Map<string, Intl.DateTimeFormat>();
export function local(t: string | number, zone: string) {
  if (!cache.has(zone))
    cache.set(
      zone,
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }),
    );
  return cache.get(zone)!.format(new Date(t)).replace(" ", "T");
}
export const dateLabel = (day: string, year = false) =>
  new Date(day.slice(0, 10) + "T12:00").toLocaleDateString(browserText("en-GB"), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  });
export const shift = (day: string, delta: number) =>
  new Date(Date.parse(day.slice(0, 10)) + delta * 86400000)
    .toISOString()
    .slice(0, 10);
export const clock = (mins: number) =>
  pad(Math.floor(mins / 60)) + ":" + pad(mins % 60);
export const mins = (t: string) =>
  Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16));
export const range = (l: Lesson, z: string) =>
  local(l.starts, z).slice(11) +
  " – " +
  local(Date.parse(l.starts) + l.duration * 60000, z).slice(11);
export function totals(d: Studio, from = "", to = "9999", asOf = to) {
  const date = (v: string) => local(v, d.settings.zone).slice(0, 10);
  const inside = (v: string) => date(v) >= from && date(v) <= to;
  const done = d.lessons.filter((l) => l.state === "done" && inside(l.starts));
  const helped = d.pupils.filter(
    (p) => !p.archived && date(p.created_at) <= asOf,
  );
  const entries = d.ledger.filter((e) => date(e.created_at) <= asOf);
  const balances = d.pupils.map((p) => balance(entries, p.id));
  const cash = d.ledger.filter(
    (e) => ["payment", "refund"].includes(e.kind) && inside(e.created_at),
  );
  const earned = done.reduce((a, l) => a + l.price, 0);
  const duration = done.reduce((a, l) => a + l.duration, 0);
  return {
    done,
    earned,
    duration,
    active: helped.length,
    cash,
    received: cash.reduce((a, b) => a + b.amount, 0),
    debt: balances.reduce((a, b) => a + Math.max(0, -b), 0),
    advance: balances.reduce((a, b) => a + Math.max(0, b), 0),
    forecast: d.lessons
      .filter((l) => pending(l) && inside(l.starts))
      .reduce((a, b) => a + b.price, 0),
  };
}
function csv(rows: unknown[][], name: string) {
  const file = rows
    .map((row) =>
      row
        .map((val) => {
          const s = String(val ?? "");
          return (
            '"' +
            (typeof val === "string" && /^[\s=+@-]/.test(s) ? "'" : "") +
            s.replaceAll('"', '""') +
            '"'
          );
        })
        .join(";"),
    )
    .join("\r\n");
  download("\uFEFF" + file, name + ".csv", "text/csv;charset=utf-8");
}
export function download(data: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function exportPeople(d: Studio) {
  csv(
    [
      [
        browserText("Name"),
        browserText("Subject"),
        browserText("Contact"),
        browserText("Grade"),
        browserText("Rate in kopecks."),
        browserText("Minutes"),
        browserText("Balance in kopecks."),
        browserText("Archive"),
      ],
      ...d.pupils.map((p) => [
        p.name,
        p.subject,
        p.info.phone,
        p.info.grade,
        p.rate,
        p.duration,
        balance(d.ledger, p.id),
        p.archived ? browserText("Yes") : browserText("No"),
      ]),
    ],
    "students",
  );
}
export function exportMoney(d: Studio, rows: Entry[]) {
  csv(
    [
      [
        (browserText("Date ·") + " ") + d.settings.zone,
        browserText("Student"),
        browserText("Transaction"),
        browserText("Balance change in kopecks."),
        browserText("Method"),
        browserText("№ lessons"),
        browserText("Comment"),
      ],
      ...rows.map((e) => [
        local(e.created_at, d.settings.zone),
        pupil(d, e.pupil).name,
        kinds(browserText)[e.kind],
        e.amount,
        methods(browserText)[e.method],
        e.lesson,
        e.note,
      ]),
    ],
    "finance",
  );
}
