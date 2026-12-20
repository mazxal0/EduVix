import type { Translator } from "./messages";
import { browserText } from "./messages";
import { useText } from "./language";
import { Select } from "./select";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ErrorLine, useData, useAction } from "./ui";
import { api, type Work } from "./model";
import {
  balance,
  balanceLabel,
  cents,
  dateLabel,
  local,
  pupil,
  rub,
  pending,
  states,
  kinds,
  methods,
  type Tools,
  type Panel,
  type Info,
  type Pupil,
} from "./studio-model";
import {providers,type Connection} from "./video";
import { PersonalInvite } from "./links";
import { Pencil, Plus, Wallet } from "lucide-react";
import { LessonRows, Entries, Initials } from "./reports";
const zones = Array.from(
  new Set([
    "Europe/Moscow",
    "Asia/Yekaterinburg",
    "Asia/Novosibirsk",
    "UTC",
    ...Intl.supportedValuesOf("timeZone"),
  ]),
);
const options = (o: Info) =>
  Object.entries(o).map(([v, n]) => (
    <option key={v} value={v}>
      {n}
    </option>
  ));
function Amount({
  label,
  value,
  name = "rate",
  positive = false,
}: {
  label: string;
  value?: number;
  name?: string;
  positive?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        required
        type="number"
        step="0.01"
        min={positive ? "0.01" : "0"}
        max="10000000"
        name={name}
        defaultValue={value == null ? "" : value / 100}
        inputMode="decimal"
      />
    </label>
  );
}
function Duration({ value }: { value: number }) {
  const tr = useText();
  return (
    <label>
      {tr("Duration, min")}
      <input
        required
        name="duration"
        type="number"
        min={5}
        max={720}
        defaultValue={value}
      />
    </label>
  );
}
function Format({ info,meeting=false }: { info?: Info;meeting?:boolean }) {
  const {data}=useData<{enabled:boolean}>(meeting?"/teacher/telemost":null);
  const connections=useData<Connection[]>(meeting?"/teacher/video":null);
  const generate=useAction();
  const [link,setLink]=useState(info?.link??"");
  const tr = useText();
  return (
    <>
      <label>
        {tr("Format")}
        <Select
          name="format"
          defaultValue={info?.format === "Очно" ? "In person" : info?.format}
        >
          <option value="Online">{tr("Online")}</option>
          <option value="In person">{tr("In person")}</option>
        </Select>
      </label>
      <label>
        {tr("Meeting link")}
        <input
          type="url"
          name="link"
          value={link} onChange={e=>setLink(e.target.value)} readOnly={generate.busy}
          placeholder="https://"
        />
      </label>
      {!link&&connections.data?.map(({provider})=><button type="button" className="button" key={provider} disabled={generate.busy} onClick={()=>void generate.run(async()=>setLink((await api<{link:string}>("/teacher/video/"+provider,"POST",{})).link))}>{tr("Create meeting")} · {tr(providers[provider])}</button>)}
      {data?.enabled&&!connections.data?.some(x=>x.provider==="telemost")&&!link&&<button type="button" className="button" disabled={generate.busy} onClick={()=>void generate.run(async()=>setLink((await api<{link:string}>("/teacher/telemost","POST",{})).link))}>{tr("Create Telemost meeting")}</button>}
      <ErrorLine message={generate.error}/>
    </>
  );
}
const fields = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Info;
};
export function SettingsForm({
  data,
  send,
  busy,
  error,
  onboard = false,
}: Tools & { onboard?: boolean }) {
  const tr = useText();
  const s = data.settings;
  return (
    <form
      className="form"
      onSubmit={(e) => {
        const f = fields(e);
        send(
          {
            action: onboard ? "onboard" : "settings",
            subject: f.subject,
            rate: cents(f.rate),
            duration: +f.duration,
            size: +f.size,
            zone: f.zone,
            dayStart: +f.dayStart,
            dayEnd: +f.dayEnd,
            step: +f.step,
          },
          onboard ? { type: "pupil" } : undefined,
        );
      }}
    >
      {!onboard && <h2>{tr("Lesson settings")}</h2>}
      <label>
        {tr("Subjects")}
        <input
          maxLength={80}
          name="subject"
          defaultValue={s.subject}
          placeholder={tr("For example, mathematics")}
        />
      </label>
      <div className="pair">
        <Amount label={tr("Rate per lesson, ₽")} value={s.rate} />
        <Duration value={s.duration} />
      </div>
      <label>
        {tr("How many students do you teach?")}
        <input
          type="number"
          name="size"
          min={0}
          max={10000}
          defaultValue={s.size || ""}
        />
      </label>
      <label>
        {tr("Time zone")}
        <Select name="zone" defaultValue={s.zone}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </Select>
      </label>
      <details open={!onboard}>
        <summary>{tr("Working hours")}</summary>
        <div className="pair">
          <label>
            {tr("Start")}
            <input
              required
              type="number"
              min={0}
              max={23}
              name="dayStart"
              defaultValue={s.day_start}
            />
          </label>
          <label>
            {tr("End")}
            <input
              required
              type="number"
              name="dayEnd"
              min={1}
              max={24}
              defaultValue={s.day_end}
            />
          </label>
        </div>
        <label>
          {tr("Calendar interval")}
          <Select name="step" defaultValue={s.step}>
            {[15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n} {tr("min")}
              </option>
            ))}
          </Select>
        </label>
      </details>
      <ErrorLine message={error} />
      <button className="button primary" disabled={busy}>
        {onboard ? tr("Continue to student") : tr("Save settings")}
      </button>
      {onboard && (
        <>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() =>
              send({
                action: "onboard",
                subject: s.subject,
                rate: s.rate,
                duration: s.duration,
                size: s.size,
                zone: s.zone,
                dayStart: s.day_start,
                dayEnd: s.day_end,
                step: s.step,
              })
            }
          >
            {tr("Skip")}
          </button>
          <Link href="/#demo" target="_blank">
            {tr("View demo")}
          </Link>
        </>
      )}
    </form>
  );
}
export function Editor(props: Tools & { panel: Panel; works: Work[] }) {
  const tr = useText();
  const { panel, data, open, send, error, busy } = props;
  const { type, l, p } = panel,
    s = data.settings;
  const [id, choose] = useState(l?.pupil ?? p?.id ?? 0);
  const [kind, change] = useState(panel.lead ? "pack" : "payment");
  const [scope, setScope] = useState("one");
  const selected = pupil(data, id) as Pupil | undefined;
  const list = data.pupils.filter(
    (v) => !v.archived || v.id === id || type === "payment",
  );
  if (type === "onboard") return <SettingsForm {...props} onboard />;
  if (type === "view" && p) return <PupilProfile {...props} p={p} />;
  if (!list.length && type !== "pupil")
    return (
      <div className="stack">
        <p>{tr("Add a student first.")}</p>
        <button
          className="button primary"
          onClick={() => open({ type: "pupil", date: type })}
        >
          {tr("Add student")}
        </button>
      </div>
    );
  const select = (
    <label>
      {tr("Student")}
      <Select
        searchable
        required
        value={id || ""}
        onChange={(e) => choose(+e.target.value)}
      >
        <option value="" disabled>
          {tr("Select student")}
        </option>
        {list.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
            {v.archived ? " " + tr("· archive") : ""}
          </option>
        ))}
      </Select>
    </label>
  );
  const method = (
    <label>
      {tr("Payment method")}
      <Select name="method" defaultValue="transfer">
        {options(methods(tr))}
      </Select>
    </label>
  );
  const cost = l && l.pupil === id ? l.price : (selected?.rate ?? s.rate);
  const info = l?.info ?? selected?.info;
  const start =
    panel.date ??
    (l
      ? local(l.starts, s.zone)
      : local(Date.now() + 3600000, s.zone).slice(0, 13) + ":00");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    const f = fields(e);
    if (type === "pupil") {
      const { name, subject, rate, duration, future, archived, ...fields } = f;
      send(
        {
          action: type,
          id: p?.id,
          name,
          subject,
          duration: +duration,
          rate: cents(rate),
          archived: !!archived,
          future: !!future,
          info: fields,
        },
        panel.date ? { type: panel.date } : !p ? { type: "view" } : undefined,
      );
    }
    if (type === "lesson") {
      const { subject, starts, price, duration, repeat, ...other } = f;
      send({
        action: type,
        id: l?.id,
        pupil: id,
        subject,
        starts,
        duration: +duration,
        repeat: +repeat || 1,
        price: cents(price),
        scope,
        info: other,
      });
    }
    if (
      type === "payment" &&
      (kind === "pack"
        ? confirm(
            tr("Lesson package") +
              " × " +
              f.quantity +
              " · " +
              rub(Math.round(cents(f.amount)*(100-(panel.discount||0))/100)) +
              "?",
          )
        : kind !== "payment"
          ? confirm(kinds(tr)[kind] + " · " + rub(cents(f.amount)) + "?")
          : true)
    )
      send({
        action: kind === "pack" ? "pack" : type,
        lead: panel.lead,
        repeat: Number(f.quantity) || 0,
        pupil: id,
        amount: cents(f.amount),
        kind,
        method: f.method,
        note: f.note,
      });
    if (type === "finish") {
      const { paid, method, ...info } = f;
      send({ action: type, id: l?.id, paid: !!paid, method, info });
    }
  };
  const done = l?.state === "done";
  return (
    <form className="form" onSubmit={submit}>
      {type === "pupil" && (
        <>
          <label>
            {tr("Full name")}
            <input
              required
              name="name"
              maxLength={100}
              defaultValue={p?.name}
            />
          </label>
          <label>
            {tr("Subject")}
            <input
              name="subject"
              maxLength={80}
              defaultValue={p?.subject ?? s.subject.split(",")[0]}
            />
          </label>
          <div className="pair">
            <Amount label={tr("Plan, ₽")} value={p?.rate ?? s.rate} />
            <Duration value={p?.duration ?? s.duration} />
          </div>
          {p && (
            <label className="check">
              <input type="checkbox" name="future" />
              {tr("Update future lesson rates")}
            </label>
          )}
          <Format info={p?.info} />
          <details>
            <summary>{tr("Contacts, goals and notes")}</summary>
            <div className="stack">
              {optionsFields(p)}
              <label>
                {tr("Time zone")}
                <Select name="zone" defaultValue={p?.info.zone ?? s.zone}>
                  {zones.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </Select>
              </label>
              <label>
                {tr("Start date")}
                <input
                  type="date"
                  name="since"
                  defaultValue={
                    p?.info.since ?? local(Date.now(), s.zone).slice(0, 10)
                  }
                />
              </label>
              <label>
                {tr("Color")}
                <input
                  type="color"
                  name="color"
                  defaultValue={p?.info.color || "#5b5bd6"}
                />
              </label>
              <label>
                {tr("Private notes")}
                <textarea name="notes" defaultValue={p?.info.notes} />
              </label>
            </div>
          </details>
          {p && (
            <label className="check">
              <input
                type="checkbox"
                name="archived"
                defaultChecked={p.archived}
              />
              {tr("Archived")}
            </label>
          )}
        </>
      )}
      {type === "payment" && (
        <>
          {panel.lead ? <strong>{selected?.name}</strong> : select}
          {selected && <p>{balanceLabel(balance(data.ledger, id))}</p>}
          {panel.lead && (
            <p>
              {tr(
                "Record only money already received. This does not charge a card.",
              )}
            </p>
          )}
          <label>
            {tr("Transaction type")}
            <Select
              disabled={!!panel.lead}
              value={kind}
              onChange={(e) => change(e.target.value)}
            >
              {options({
                payment: tr("Payment or prepayment"),
                pack: tr("Lesson package"),
                refund: tr("Refund"),
                credit: tr("Student credit"),
                debit: tr("Extra charge"),
              })}
            </Select>
          </label>
          {kind === "pack" && (
            <label>
              {tr("Lessons in package")}
              <input
                type="number"
                min={1}
                max={100}
                name="quantity"
                required
                defaultValue={8}
              />
            </label>
          )}
          {!!panel.discount&&<strong>{tr("Enter price before discount")} · −{panel.discount}%</strong>}
          <Amount
            name="amount"
            label={
              kind === "pack" ? tr("Total package price, ₽") : tr("Amount, ₽")
            }
            positive
          />
          {method}
          <label>
            {tr("Comment")}
            <input
              required={["credit", "debit"].includes(kind)}
              name="note"
              maxLength={400}
            />
          </label>
        </>
      )}
      {type === "lesson" && done && l && (
        <>
          <h3>
            {selected?.name} · {l.subject}
          </h3>
          <p>
            {local(l.starts, s.zone).replace("T", " ")} · {rub(l.price)}
          </p>
          {l.pack && (
            <small>
              {tr("Lesson package")} №{l.pack}
            </small>
          )}
          {Object.entries(l.info).map(([k, v]) =>
            v ? (
              <p key={k}>
                <b>{infoTitles(tr)[k] || k}</b>{" "}
                {k === "format" && (v === "Online" || v === "In person")
                  ? tr(v)
                  : v}
              </p>
            ) : null,
          )}
        </>
      )}
      {type === "lesson" && !done && (
        <>
          {l && l.id > 0 && pending(l) && (
            <button
              type="button"
              className="button primary"
              onClick={() => open({ type: "finish", l })}
            >
              {tr("Finish lesson")}
            </button>
          )}
          {select}
          <label>
            {tr("Date and time ·")} {s.zone}
            <input
              required
              type="datetime-local"
              name="starts"
              defaultValue={start}
            />
          </label>
          <div className="stack" key={id}>
            <label>
              {tr("Subject")}
              <input
                name="subject"
                maxLength={80}
                required
                defaultValue={
                  l && l.pupil === id
                    ? l.subject
                    : (selected?.subject ?? s.subject.split(",")[0])
                }
              />
            </label>
            <div className="pair">
              <Amount name="price" label={tr("Price, ₽")} value={cost} />
              <Duration
                value={
                  l && l.pupil === id
                    ? l.duration
                    : (selected?.duration ?? s.duration)
                }
              />
            </div>
            <label>
              {tr("Topic")}
              <input name="topic" defaultValue={l?.info.topic} />
            </label>
            {!l?.id && (
              <label>
                {tr("Repeat weekly")}
                <Select name="repeat" defaultValue={1}>
                  <option value={1}>{tr("No repeat")}</option>
                  {Array.from({ length: 103 }, (_, i) => (
                    <option key={i} value={i + 2}>
                      {i + 2} {tr("wk.")}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <Format info={info} meeting />
            <label>
              {tr("Lesson plan")}
              <textarea name="plan" defaultValue={l?.info.plan} />
            </label>
          </div>
          {!!l?.id && (
            <label>
              {tr("Apply changes")}
              <Select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="one">{tr("This lesson")}</option>
                <option value="future">{tr("This and future lessons")}</option>
                <option value="all">{tr("All open lessons")}</option>
              </Select>
            </label>
          )}
        </>
      )}
      {type === "finish" && l && (
        <>
          <h3>
            {selected?.name} ·{" "}
            {cost > 0 && selected?.remaining ? tr("Lesson package") : rub(cost)}
          </h3>
          {["result", "performance", "repeat", "homework"].map((k) => (
            <label key={k}>
              {infoTitles(tr)[k]}
              <input name={k} />
            </label>
          ))}
          {cost > 0 && selected?.remaining ? (
            <p>
              {tr("Package after lesson")} · {selected.remaining - 1}
            </p>
          ) : (
            <>
              <label className="check">
                <input type="checkbox" name="paid" />
                {tr("Payment received")} {rub(cost)}
              </label>
              {method}
            </>
          )}
          <Link target="_blank" href="/teacher/constructor">
            {tr("Assign via builder ↗")}
          </Link>
        </>
      )}
      <ErrorLine message={error} />
      {!done && (
        <button className="button primary" disabled={busy}>
          {type === "payment"
            ? tr("Record transaction")
            : type === "finish"
              ? tr("Complete lesson")
              : type === "lesson"
                ? tr("Save lesson")
                : tr("Save student")}
        </button>
      )}
      {l && l.id > 0 && type === "lesson" && (
        <>
          <button
            type="button"
            className="button"
            onClick={() =>
              open({
                type: "lesson",
                l: { ...l, id: 0, state: "planned" },
                date: start,
              })
            }
          >
            {tr("Copy")}
          </button>
          {pending(l) && (
            <details>
              <summary>{tr("Cancellation or absence")}</summary>
              {["cancelled", "student_cancelled", "missed"].map((state) => (
                <button
                  type="button"
                  disabled={busy}
                  key={state}
                  className="button danger"
                  onClick={() => {
                    if (
                      confirm(
                        states(tr)[state] +
                          " · " +
                          (scope === "one"
                            ? tr("one lesson")
                            : tr("selected lessons")) +
                          "?",
                      )
                    )
                      send({ action: "cancel", id: l.id, state, scope });
                  }}
                >
                  {states(tr)[state]}
                </button>
              ))}
            </details>
          )}
        </>
      )}
    </form>
  );
}
const infoTitles = (tr: Translator): Info => ({
  plan: tr("Plan"),
  topic: tr("Topic"),
  format: tr("Format"),
  link: tr("Meeting"),
  result: tr("Covered in class?"),
  performance: tr("Student performance?"),
  repeat: tr("Review topics?"),
  homework: tr("Homework"),
});
function optionsFields(p?: Pupil) {
  return Object.entries({
    grade: browserText("Grade"),
    goal: browserText("Goal"),
    phone: browserText("Student contact"),
    parent: browserText("Parent contact"),
    tags: browserText("Tags"),
  }).map(([key, title]) => (
    <label key={key}>
      {title}
      <input name={key} defaultValue={p?.info[key]} />
    </label>
  ));
}

function PupilProfile(props: Tools & { p: Pupil; works: Work[] }) {
  const tr = useText();
  const { data, p, open } = props;
  const lessons = data.lessons.filter((l) => l.pupil === p.id),
    entries = data.ledger.filter((e) => e.pupil === p.id);
  const count = lessons.filter((l) => l.state === "done").length;
  const now=Date.now();
  const upcoming=lessons.filter(l=>pending(l)&&Date.parse(l.starts)+l.duration*60000>now);
  const next=upcoming[0];
  const futureIds=new Set(upcoming.map(l=>l.id));
  const history=lessons.filter(l=>!futureIds.has(l.id)).reverse();
  const [tab, set] = useState(0);
  return (
    <div className="pupil-detail stack">
      <header className="pupil-title">
        <Initials p={p} />
        <div>
          <h3>{p.name}</h3>
          {!!p.remaining && (
            <p>
              {tr("Prepaid lessons")} · {p.remaining}
            </p>
          )}
          <span>
            {[p.subject, rub(p.rate) + " / " + p.duration + (" " + tr("min"))]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        <button
          className="icon-btn"
          title={tr("Edit")}
          aria-label={tr("Edit")}
          onClick={() => open({ type: "pupil", p })}
        >
          <Pencil size={17} />
        </button>
      </header>
      <div className="actions">
        {!p.archived && (
          <button
            className="button primary"
            onClick={() => open({ type: "lesson", p })}
          >
            <Plus size={16} />
            {tr("Add lesson")}
          </button>
        )}
        <button className="button" onClick={() => open({ type: "payment", p })}>
          <Wallet size={16} />
          {tr("Record payment")}
        </button>
      </div>
      <div className="subtabs">
        {[tr("Overview"), tr("Lessons"), tr("Finances"), tr("Notes")].map(
          (t, i) => (
            <button key={t} aria-pressed={tab === i} onClick={() => set(i)}>
              {t}
            </button>
          ),
        )}
      </div>
      {tab === 0 && (
        <>
          {next && <div className="pupil-next">
            <button type="button" onClick={()=>open({type:"lesson",l:next})}>
              <small>{Date.parse(next.starts)<=now?tr("Now"):tr("Next up")}</small>
              <strong>{dateLabel(local(next.starts,data.settings.zone))} · {local(next.starts,data.settings.zone).slice(11)}</strong>
              <span>{next.info.topic||next.subject}</span>
            </button>
            {next.info.link?.startsWith("https://")&&<a className="button" href={next.info.link} target="_blank" rel="noopener noreferrer">{tr("Join class")}</a>}
          </div>}
          <div className="profile-summary">
            <button className="pupil-balance" onClick={()=>set(2)}>{balanceLabel(balance(entries, p.id))} <span aria-hidden>→</span></button>
            <p>
              {tr("Lessons completed ·")} {count}
            </p>
            <p>
              {tr("Received ·")}{" "}
              {rub(
                entries
                  .filter((e) => ["payment", "refund"].includes(e.kind))
                  .reduce((a, b) => a + b.amount, 0),
              )}
            </p>
          </div>
          <PersonalInvite p={p} reload={props.reload} zone={data.settings.zone}/>
          <div className="pupil-facts">
            {Object.entries({
              phone: tr("Contact"),
              parent: tr("Parent"),
              grade: tr("Grade"),
              goal: tr("Goal"),
              tags: tr("Tags"),
              since: tr("Since"),
            }).map(([k, v]) =>
              p.info[k] ? (
                <p key={k}><span>{v}</span><b>{p.info[k]}</b></p>
              ) : null,
            )}
          </div>
        </>
      )}
      {tab === 1 && <><h3>{tr("Upcoming classes")}</h3><LessonRows {...props} rows={upcoming} dates />{!!history.length&&<><h3>{tr("Lesson history")}</h3><LessonRows {...props} rows={history} dates /></>}</>}
      {tab === 2 && <Entries data={data} rows={entries} />}
      {tab === 3 && <p className="pupil-notes">{p.info.notes || tr("No notes yet")}</p>}
    </div>
  );
}
