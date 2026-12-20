import {browserText} from "./messages";
import {useText} from "./language";
import { Select } from "./select";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Search,
  Link2,
  UserRoundCheck,
  Clock3,
  CalendarDays,
  ChevronRight,
  Download,
  Plus,
  Users,
  Wallet,
  Video,
  Check,
  ChartColumn,
} from "lucide-react";
import { InvitePanel } from "./links";
import type { Work } from "./model";
import { Heading, Empty } from "./ui";
import {
  type Tools,
  type Entry,
  type Lesson,
  type Studio,
  local,
  range,
  dateLabel,
  shift,
  totals,
  pending,
  balance,
  rub,
  pupil,
  states,
  balanceLabel,
  exportMoney,
  exportPeople,
  kinds,
  methods,
} from "./studio-model";

export function LessonRows(
  props: Tools & { rows: Lesson[]; dates?: boolean; next?: number },
) {
 const tr=useText();
  const { data, rows, open, dates, next } = props;
  const zone = data.settings.zone;
  if (!rows.length) return <Empty>{tr("No lessons yet")}</Empty>;
  return (
    <div>
      {rows.map((l) => {
        const p = pupil(data, l.pupil),
          amount = balance(data.ledger, p.id);
        const charges = data.ledger.filter(
          (e) => e.pupil === p.id && e.kind === "charge",
        );
        const charge = charges.find((e) => e.lesson === l.id);
        const unpaid = charge
          ? Math.min(
              l.price,
              Math.max(
                0,
                -amount +
                  charges
                    .filter((e) => e.id > charge.id)
                    .reduce((a, e) => a + e.amount, 0),
              ),
            )
          : 0;
        return (
          <div
            className={"lesson-line" + (next === l.id ? " nearest" : "")}
            key={l.id}
          >
            <button
              className="bare lesson-core"
              style={{ borderColor: p.info.color || "var(--accent)" }}
              onClick={() => open({ type: "lesson", l })}
            >
              <span>
                {dates && (
                  <small>{dateLabel(local(l.starts, zone), true)}</small>
                )}
                {range(l, zone)}
              </span>
              <span>
                <b>{p.name}</b>
                <small>
                  {[l.subject, l.info.topic].filter(Boolean).join(" · ")}
                </small>
              </span>
              <span>
                {rub(l.price)}
                <small>
                  {l.state === "done"
                    ? unpaid
                      ? (tr("Due") + " ") + rub(unpaid)
                      : tr("Paid")
                    : states(tr)[l.state]}
                </small>
              </span>
            </button>
            {l.info.link && l.info.link.startsWith("https://") && (
              <a
                href={l.info.link}
                rel="noreferrer"
                target="_blank"
                aria-label={tr("Video call")}
                className="icon-btn"
              >
                <Video size={18} />
              </a>
            )}
            {pending(l) && (
              <button
                className="icon-btn"
                title={tr("Finish lesson")}
                onClick={() => open({ type: "finish", l })}
              >
                <Check size={18} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
function Trend({ data, today }: { data: Studio; today: string }) {
 const tr=useText();
  const [period, set] = useState(7);
  const [hover, mark] = useState(-1);
  const count = period === 365 ? 12 : period === 90 ? 13 : period;
  const bars = Array.from({ length: count }, (_, i) => {
    const offset = i - count + 1;
    const first =
      period === 365
        ? new Date(
            Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 + offset, 1),
          )
            .toISOString()
            .slice(0, 10)
        : shift(today, period === 90 ? offset * 7 - 6 : offset);
    const last =
      period === 365
        ? new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7), 0))
            .toISOString()
            .slice(0, 10)
        : shift(first, period === 90 ? 6 : 0);
    const entries = data.ledger.filter((e) => {
      const day = local(e.created_at, data.settings.zone).slice(0, 10);
      return (
        ["payment", "refund"].includes(e.kind) && day >= first && day <= last
      );
    });
    const value = entries.reduce((a, b) => a + b.amount, 0);
    const label =
      period === 365
        ? first.slice(5, 7) + "/" + first.slice(2, 4)
        : first.slice(8) + "." + first.slice(5, 7);
    return { value, label, first, last };
  });
  const max = Math.max(...bars.map((b) => Math.abs(b.value)), 1);
  const current = bars[hover];
  return (
    <section className="card stack">
      <div className="row">
        <h2>{tr("Payments")}</h2>
        <Select
          aria-label={tr("Chart period")}
          value={period}
          onChange={(e) => {
            set(+e.target.value);
            mark(-1);
          }}
        >
          {optionsPeriod()}
        </Select>
      </div>
      <strong>
        {current
          ? current.label + " · " + rub(current.value)
          : rub(bars.reduce((a, b) => a + b.value, 0))}
      </strong>
      <div className="bars" onMouseLeave={() => mark(-1)}>
        {bars.map((b, i) => (
          <Link
            key={i}
            href={"/teacher/finance?from=" + b.first + "&to=" + b.last}
            onMouseEnter={() => mark(i)}
            onFocus={() => mark(i)}
            onBlur={() => mark(-1)}
            aria-label={b.label + " " + rub(b.value)}
          >
            <i
              style={{
                height: Math.max(2, (Math.abs(b.value) * 96) / max),
                background: b.value < 0 ? "var(--danger)" : undefined,
              }}
            />
            <small>
              {i % (count > 15 ? 6 : count > 8 ? 3 : 1) === 0 ? b.label : ""}
            </small>
          </Link>
        ))}
      </div>
    </section>
  );
}
function optionsPeriod() {
  return (
    <>
      <option value="7">{browserText("Week")}</option>
      <option value="30">{browserText("Month")}</option>
      <option value="90">{browserText("13 weeks")}</option>
      <option value="365">{browserText("Year")}</option>
    </>
  );
}
export function Dashboard(
  props: Tools & { name: string; now: number; works: Work[] },
) {
 const tr=useText();
  const { data, open, name, now, works } = props,
    z = data.settings.zone;
  const stamp = local(now, z),
    today = stamp.slice(0, 10),
    hour = +stamp.slice(11, 13);
  const month = today.slice(0, 8) + "01",
    prev = shift(month, -1);
  const a = totals(data, month, today),
    b = totals(
      data,
      prev.slice(0, 8) + "01",
      prev.slice(0, 8) +
        (today.slice(8) < prev.slice(8) ? today.slice(8) : prev.slice(8)),
    );
  const [offset,setOffset]=useState(0);
  const day=shift(today,offset);
  const agenda=new Map<string,Lesson[]>();
  for(const l of data.lessons){
    const key=local(l.starts,z).slice(0,10);
    if(!agenda.has(key))agenda.set(key,[]);
    agenda.get(key)!.push(l);
  }
  const rows=agenda.get(day)??[];
  const schedule=()=>open(data.pupils.some(p=>!p.archived)?{type:"lesson",date:offset?day+"T10:00":undefined}:{type:"pupil"});
  const next = data.lessons.find(
    (l) => pending(l) && Date.parse(l.starts) + l.duration * 60000 > now,
  );
  const review = works.filter((w) => w.pending),
    late = works.filter((w) => !w.submitted_at && w.due && w.due < today);
  const debtors = data.pupils.filter((p) => balance(data.ledger, p.id) < 0);
  const values = [
    [tr("Received"), a.received, b.received, true, Wallet],
    [tr("Lessons completed"), a.done.length, b.done.length, false, CalendarDays],
    [tr("Active students"), a.active, b.active, false, Users],
    [tr("Outstanding"), a.debt, b.debt, true, ChartColumn],
  ] as const;
  return (
    <div className="day-home">
      <Heading
        title={
          (hour < 6
            ? tr("Good evening")
            : hour < 12
              ? tr("Good morning")
              : hour < 18
                ? tr("Good afternoon")
                : tr("Good evening")) +
          ", " +
          name.split(" ")[0]
        }
        subtitle={dateLabel(today, true)}
        action={
          <button
            className="button primary"
            onClick={schedule}
          >
            <Plus size={18} />
            {tr("Add lesson")}
          </button>
        }
      />
      {(() => {
        const steps = [
          { label: tr("Subject and rate"), type: "onboard", done: data.settings.onboarded },
          { label: tr("First student"), type: "pupil", done: data.pupils.some(p => !p.archived) },
          { label: tr("First lesson"), type: "lesson", done: data.lessons.some(l => !l.state.endsWith("cancelled")) },
        ];
        const completed = steps.filter(s => s.done).length;
        return completed < steps.length && (
          <section className="card" data-testid="setup">
            <strong>{tr("Getting started")} · {completed}/3</strong>
            <div style={{display:"flex", gap:8,flexWrap:"wrap",marginBlock:12}}>
              {steps.map(({label,type,done}, i) =>
                <button key={type} className="button" disabled={done || (type === "lesson" && !steps[1].done)}
                  onClick={() => open({type})}>
                  {done ? <Check size={16}/> : i+1} {label}
                </button>)}
            </div>
            <Link href="/teacher/settings">{tr("Set up trial booking")}</Link> ·{" "}
            <Link href="/teacher/crm">{tr("Review trial requests")}</Link>
          </section>
        );
      })()}
      <div className="stats">
        {values.map(([label, n, prior, money, Icon]) => (
          <article key={label}>
            <span>
              <Icon size={17} />
              {label}
            </span>
            <strong>{money ? rub(n) : n}</strong>
            <small title={tr("Compared with the same dates last month")}>
              {n > prior ? "+" : ""}
              {money ? rub(n - prior) : n - prior}
              {prior
                ? " · " + Math.round(((n - prior) * 100) / prior) + "%"
                : ""}{" "}
              {tr("vs last mo.")}
            </small>
          </article>
        ))}
      </div>
      <div className="dash-grid">
        <div className="stack">
          <section className="card stack">
            <div className="row">
              <h2>
                {offset===0?tr("Today ·"):dateLabel(day)+" ·"}{" "}
                {rows.filter((l) => pending(l) || l.state === "done").length}
              </h2>
              <Link className="inline" href="/teacher/schedule">
                {tr("Schedule")} <ArrowUpRight size={16} />
              </Link>
            </div>
            <div className="week-strip" aria-label={z}>
              {Array.from({length:7},(_,i)=>{
                const d=shift(today,i);
                const count=(agenda.get(d)??[]).filter(l=>pending(l)||l.state==="done").length;
                return <button key={d} title={dateLabel(d)} aria-pressed={i===offset} onClick={()=>setOffset(i)}>
                  {new Date(d+"T12:00").toLocaleDateString(tr("en-GB"),{weekday:"short"})}
                  <b>{Number(d.slice(-2))}</b><i data-busy={count>0}/>
                </button>
              })}
            </div>
            {next && !offset && (
              <p className="muted">
                {Date.parse(next.starts) < now ? tr("Now") : tr("Next up")} ·{" "}
                {pupil(data, next.pupil).name} ·{" "}
                {dateLabel(local(next.starts, z)) +
                  ((" " + tr("at")) + " ") +
                  local(next.starts, z).slice(11)}
              </p>
            )}
            {rows.length ? (
              <LessonRows {...props} rows={rows} next={next?.id} />
            ) : (
              <div className="no-day">
                <CalendarDays size={28} />
                <h3>{offset?tr("Free day"):tr("No lessons today")}</h3>
                <button
                  className="button"
                  onClick={schedule}
                >
                  {data.pupils.length
                    ? tr("Schedule lesson")
                    : tr("Add first student")}
                </button>
              </div>
            )}
          </section>
        </div>
        <div className="stack">
          <section className="card stack">
            <h2>{tr("Needs attention")}</h2>
            {!review.length && !late.length && !debtors.length && (
              <p className="muted">{tr("No outstanding payments or reviews")}</p>
            )}
            {debtors.map((p) => (
              <button
                className="bare row"
                key={p.id}
                onClick={() => open({ type: "payment", p })}
              >
                {p.name}
                <span className="warn">
                  {balanceLabel(balance(data.ledger, p.id))}
                </span>
              </button>
            ))}
            {[...review, ...late].map((w) => (
              <Link
                className="row"
                key={w.id}
                href={"/teacher/analytics/" + w.id}
              >
                {w.student} · {w.title}
                <small>{w.pending ? tr("Review") : tr("Overdue")}</small>
              </Link>
            ))}
          </section>

          <section className="card shortcuts">
            {[
              ["pupil", tr("Add student")],
              ["payment", tr("Record payment")],
            ].map(([type, title]) => (
              <button key={type} onClick={() => open({ type })}>
                <Plus size={17} />
                {title}
              </button>
            ))}
            <Link href="/teacher/constructor">
              <Plus size={17} />
              {tr("Assign work")}
            </Link>
          </section>
        </div>
      </div>
      <details className="month-trend"><summary>{tr("Monthly trends")}</summary><Trend data={data} today={today} /></details>
    </div>
  );
}

export function Initials({ p }: { p: Studio["pupils"][number] }) {
  const initials = p.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const swatch = ["#3466a4", "#ac623e", "#337964", "#7658ab", "#b34c67"][
    p.id % 5
  ];
  const color =
    p.info.color &&
    /^#[a-f0-9]{6}$/i.test(p.info.color) &&
    p.info.color !== "#5b5bd6"
      ? p.info.color
      : swatch;
  return (
    <span
      aria-hidden
      className="monogram"
      style={{
        background: "color-mix(in srgb," + color + " 15%,var(--surface))",
        color: "color-mix(in srgb," + color + " 60%,var(--ink))",
      }}
    >
      {initials}
    </span>
  );
}
export function People({ data, open }: Tools) {
 const tr=useText();
  const [q, set] = useState(""),
    [mode, modeSet] = useState("list"),
    [filter, filterSet] = useState("active"),
    [sort, sortSet] = useState("name");
  const now = Date.now();
  const waiting = (p: Studio["pupils"][number]) =>
    !!p.invite_until && Date.parse(p.invite_until) > now;
  const groups = [
    ["active", tr("Active")],
    ["unlinked", tr("Unlinked")],
    ["debt", tr("Unpaid")],
    ["archive", tr("Archive")],
  ];
  const candidates = (key: string) =>
    data.pupils.filter((p) =>
      key === "archive"
        ? p.archived
        : key === "debt"
          ? !p.archived && balance(data.ledger, p.id) < 0
          : !p.archived && (key !== "unlinked" || !p.account),
    );
  const rows = candidates(filter)
    .filter((p) =>
      [p.name, p.subject, p.info.tags, p.info.phone, p.account_name]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
    )
    .map((p) => ({
      p,
      amount: balance(data.ledger, p.id),
      next: data.lessons.find(
        (l) =>
          l.pupil === p.id &&
          pending(l) &&
          Date.parse(l.starts) + l.duration * 60000 > now,
      ),
    }))
    .sort((a, b) =>
      sort === "name"
        ? a.p.name.localeCompare(b.p.name, "en")
        : sort === "next"
          ? (a.next?.starts ?? "z").localeCompare(b.next?.starts ?? "z")
          : a.amount - b.amount,
    );
  return (
    <section className="directory">
      <Heading
        title={tr("Students")}
        action={
          <div className="actions">
            <button
              className="button export"
              aria-label={tr("Download CSV")}
              title={tr("Download CSV")}
              onClick={() => exportPeople(data)}
            >
              <Download size={17} />
              <span>{tr("Export")}</span>
            </button>
            <button
              className="button primary"
              onClick={() => open({ type: "pupil" })}
            >
              <Plus size={17} />
              {tr("Add student")}
            </button>
          </div>
        }
      />
      <div className="subtabs">
        {groups.map(([key, title]) => (
          <button
            key={key}
            aria-pressed={key === filter}
            onClick={() => filterSet(key)}
          >
            {title}
            <span>{candidates(key).length}</span>
          </button>
        ))}
      </div>
      <div className="toolbar roster-tools">
        <div className="roster-search">
          <Search size={16} />
          <input
            aria-label={tr("Find student")}
            type="search"
            placeholder={tr("Name, subject or tag")}
            value={q}
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <Select
          aria-label={tr("Sort")}
          value={sort}
          onChange={(e) => sortSet(e.target.value)}
        >
          <option value="name">{tr("By name")}</option>
          <option value="debt">{tr("By debt")}</option>
          <option value="next">{tr("By lesson")}</option>
        </Select>
        <Select
          aria-label={tr("View")}
          value={mode}
          onChange={(e) => modeSet(e.target.value)}
        >
          <option value="list">{tr("List")}</option>
          <option value="cards">{tr("Cards")}</option>
          <option value="table">{tr("Table")}</option>
        </Select>
      </div>
      {rows.length ? (
        <div className={"roster " + mode}>
          <div className="roster-head">
            <span>{tr("Student")}</span>
            <span>{tr("Next lesson")}</span>
            {mode === "table" && <span>{tr("Plan lesson")}</span>}
            <span>{tr("Balance")}</span>
            <span>{tr("Account")}</span>
          </div>
          {rows.map(({ p, amount, next }) => {
            const show = () => open({ type: "view", p }),
              t = next && local(next.starts, data.settings.zone);
            return (
              <article className="roster-item" key={p.id}>
                <button className="bare roster-name" onClick={show}>
                  <Initials p={p} />
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {p.subject || tr("No subject")}
                      {p.info.grade ? " · " + p.info.grade + (" " + tr("grade.")) : ""}
                    </small>
                  </span>
                </button>
                <button
                  className="bare roster-next"
                  onClick={() =>
                    next
                      ? open({ type: "lesson", l: next })
                      : open({ type: "lesson", p })
                  }
                  disabled={!next && p.archived}
                >
                  {t ? (
                    <>
                      <Clock3 size={14} />
                      {dateLabel(t)} · {t.slice(11)}
                    </>
                  ) : p.archived ? (
                    "—"
                  ) : (
                    <>
                      <Plus size={14} />
                      {tr("Schedule")}
                    </>
                  )}
                </button>
                {mode === "table" && (
                  <span className="roster-rate">
                    {rub(p.rate)} / {p.duration} {tr("min")}
                  </span>
                )}
                <button
                  className={
                    "bare roster-balance " +
                    (amount < 0 ? "warn" : amount > 0 ? "good" : "muted")
                  }
                  onClick={() => open({ type: "payment", p })}
                >
                  {amount ? balanceLabel(amount) : "0 ₽"}
                </button>
                <button
                  className={
                    "bare access-state " +
                    (p.account ? "linked" : waiting(p) ? "pending" : "")
                  }
                  onClick={show}
                >
                  {p.account ? (
                    <>
                      <UserRoundCheck size={16} />
                      {tr("Linked")}
                    </>
                  ) : p.archived ? (
                    tr("Archived")
                  ) : (
                    <>
                      <Link2 size={16} />
                      {waiting(p) ? tr("Link issued") : tr("Invite")}
                    </>
                  )}
                </button>
                <button
                  className="icon-btn roster-open"
                  aria-label={(tr("Record ·") + " ") + p.name}
                  onClick={show}
                >
                  <ChevronRight size={17} />
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty>
          {data.pupils.length
            ? tr("No students found")
            : tr("Add your first student and create a personal link in their record.")}
        </Empty>
      )}
      <details className="general">
        <summary>{tr("General link for new students")}</summary>
        <InvitePanel />
      </details>
    </section>
  );
}
export function Entries({ data, rows }: { data: Studio; rows: Entry[] }) {
 const tr=useText();
  return rows.length ? (
    <div>
      {rows.map((e) => (
        <div key={e.id} className="row work-row">
          <div>
            <b>{pupil(data, e.pupil).name}</b>
            <small>
              {local(e.created_at, data.settings.zone).replace("T", " ")} ·{" "}
              {kinds(tr)[e.kind]} {methods(tr)[e.method]} {e.note}
            </small>
          </div>
          <b className={e.amount > 0 ? "good" : ""}>
            {e.amount > 0 ? "+" : ""}
            {rub(e.amount)}
          </b>
        </div>
      ))}
    </div>
  ) : (
    <Empty>{tr("No transactions in this period")}</Empty>
  );
}
export function Finance({ data, open, now }: Tools & { now: number }) {
 const tr=useText();
  const params = useSearchParams(),
    today = local(now, data.settings.zone).slice(0, 10);
  const [from, start] = useState(
      params.get("from") || today.slice(0, 8) + "01",
    ),
    [to, end] = useState(
      params.get("to") ||
        shift(
          new Date(
            Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 1),
          ).toISOString(),
          -1,
        ),
    );
  const [id, select] = useState(0);
  const filtered = {
    ...data,
    pupils: data.pupils.filter((p) => !id || p.id === id),
    lessons: data.lessons.filter((p) => !id || p.pupil === id),
    ledger: data.ledger.filter((p) => !id || p.pupil === id),
  };
  const a = totals(filtered, from, to);
  const rows = filtered.ledger.filter((e) => {
    const t = local(e.created_at, data.settings.zone).slice(0, 10);
    return t >= from && t <= to;
  });
  const metrics = [
    [tr("Received"), a.received],
    [tr("Earned"), a.earned],
    [tr("Closing debt"), a.debt],
    [tr("Closing credit"), a.advance],
    [tr("Scheduled value"), a.forecast],
    [
      tr("Average per lesson"),
      a.done.length ? Math.round(a.earned / a.done.length) : 0,
    ],
    [tr("Per hour"), a.duration ? Math.round((a.earned * 60) / a.duration) : 0],
  ] as const;
  return (
    <>
      <Heading
        title={tr("Finances")}
        action={
          <button
            className="button primary"
            onClick={() => open({ type: "payment" })}
          >
            <Plus size={18} />
            {tr("Record payment")}
          </button>
        }
      />
      <div className="toolbar">
        <input
          aria-label={tr("From")}
          type="date"
          value={from}
          max={to}
          onChange={(e) => start(e.target.value)}
        />
        <input
          aria-label={tr("To")}
          type="date"
          value={to}
          min={from}
          onChange={(e) => end(e.target.value)}
        />
        <Select
          aria-label={tr("Student")}
          value={id}
          onChange={(e) => select(+e.target.value)}
        >
          <option value={0}>{tr("All students")}</option>
          {data.pupils.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <button className="button" onClick={() => exportMoney(data, rows)}>
          <Download size={16} />
          {tr("Report CSV")}
        </button>
      </div>
      {!from || !to || from > to ? (
        <p role="alert">{tr("Select a period")}</p>
      ) : (
        <>
          <div className="stats">
            {metrics.map(([k, n]) => (
              <article key={k}>
                <span>{k}</span>
                <strong>{rub(n)}</strong>
              </article>
            ))}
          </div>
          <div className="dash-grid">
            <section className="card">
              <h2>{tr("Transactions")}</h2>
              <Entries data={data} rows={rows} />
            </section>
            <div className="stack">
              <section className="card stack">
                <h2>{tr("Current balance")}</h2>
                {filtered.pupils.map((p) => (
                  <button
                    key={p.id}
                    className="bare row"
                    onClick={() => open({ type: "payment", p })}
                  >
                    {p.name}
                    <b>{balanceLabel(balance(data.ledger, p.id))}</b>
                  </button>
                ))}
              </section>
              <section className="card stack">
                <h2>{tr("Earnings by subject")}</h2>
                {Array.from(new Set(a.done.map((l) => l.subject))).map((v) => (
                  <p className="row" key={v}>
                    {v}
                    <b>
                      {rub(
                        a.done
                          .filter((l) => l.subject === v)
                          .reduce((n, l) => n + l.price, 0),
                      )}
                    </b>
                  </p>
                ))}
                {!a.done.length && tr("No completed lessons")}
              </section>
              <details className="card">
                <summary>{tr("How totals work")}</summary>{tr("Received includes payments minus refunds by transaction date. Earnings use completed lessons by lesson date. Scheduled totals cover open lessons. Debt and credit are calculated separately for each student.")}
              </details>
            </div>
          </div>
        </>
      )}
    </>
  );
}
