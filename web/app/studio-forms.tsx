import { Select } from "./select";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ErrorLine } from "./ui";
import { type Work } from "./model";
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
  return (
    <label>
      Duration, min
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
function Format({ info }: { info?: Info }) {
  return (
    <>
      <label>
        Format
        <Select name="format" defaultValue={info?.format}>
          <option>Online</option>
          <option>In person</option>
        </Select>
      </label>
      <label>
        Meeting link
        <input
          type="url"
          name="link"
          defaultValue={info?.link}
          placeholder="https://"
        />
      </label>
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
      {!onboard && <h2>Lesson settings</h2>}
      <label>
        Subjects
        <input
          maxLength={80}
          name="subject"
          defaultValue={s.subject}
          placeholder="For example, mathematics"
        />
      </label>
      <div className="pair">
        <Amount label="Rate per lesson, ₽" value={s.rate} />
        <Duration value={s.duration} />
      </div>
      <label>
        How many students do you teach?
        <input
          type="number"
          name="size"
          min={0}
          max={10000}
          defaultValue={s.size || ""}
        />
      </label>
      <label>
        Time zone
        <Select name="zone" defaultValue={s.zone}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </Select>
      </label>
      <details open={!onboard}>
        <summary>Working hours</summary>
        <div className="pair">
          <label>
            Start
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
            End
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
          Calendar interval
          <Select name="step" defaultValue={s.step}>
            {[15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </Select>
        </label>
      </details>
      <ErrorLine message={error} />
      <button className="button primary" disabled={busy}>
        {onboard ? "Continue to student" : "Save settings"}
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
            Skip
          </button>
          <Link href="/#demo" target="_blank">
            View demo
          </Link>
        </>
      )}
    </form>
  );
}
export function Editor(props: Tools & { panel: Panel; works: Work[] }) {
  const { panel, data, open, send, error, busy } = props;
  const { type, l, p } = panel,
    s = data.settings;
  const [id, choose] = useState(l?.pupil ?? p?.id ?? 0);
  const [kind, change] = useState("payment");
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
        <p>Add a student first.</p>
        <button
          className="button primary"
          onClick={() => open({ type: "pupil", date: type })}
        >
          Add student
        </button>
      </div>
    );
  const select = (
    <label>
      Student
      <Select
        searchable
        required
        value={id || ""}
        onChange={(e) => choose(+e.target.value)}
      >
        <option value="" disabled>
          Select student
        </option>
        {list.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
            {v.archived ? " · archive" : ""}
          </option>
        ))}
      </Select>
    </label>
  );
  const method = (
    <label>
      Payment method
      <Select name="method" defaultValue="transfer">
        {options(methods)}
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
      (kind !== "payment"
        ? confirm(kinds[kind] + " · " + rub(cents(f.amount)) + "?")
        : true)
    )
      send({
        action: type,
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
            Full name
            <input
              required
              name="name"
              maxLength={100}
              defaultValue={p?.name}
            />
          </label>
          <label>
            Subject
            <input
              name="subject"
              maxLength={80}
              defaultValue={p?.subject ?? s.subject.split(",")[0]}
            />
          </label>
          <div className="pair">
            <Amount label="Plan, ₽" value={p?.rate ?? s.rate} />
            <Duration value={p?.duration ?? s.duration} />
          </div>
          {p && (
            <label className="check">
              <input type="checkbox" name="future" />
              Update future lesson rates
            </label>
          )}
          <Format info={p?.info} />
          <details>
            <summary>Contacts, goals and notes</summary>
            <div className="stack">
              {optionsFields(p)}
              <label>
                Time zone
                <Select name="zone" defaultValue={p?.info.zone ?? s.zone}>
                  {zones.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </Select>
              </label>
              <label>
                Start date
                <input
                  type="date"
                  name="since"
                  defaultValue={
                    p?.info.since ?? local(Date.now(), s.zone).slice(0, 10)
                  }
                />
              </label>
              <label>
                Color
                <input
                  type="color"
                  name="color"
                  defaultValue={p?.info.color || "#5b5bd6"}
                />
              </label>
              <label>
                Private notes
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
              Archived
            </label>
          )}
        </>
      )}
      {type === "payment" && (
        <>
          {select}
          {selected && <p>{balanceLabel(balance(data.ledger, id))}</p>}
          <label>
            Transaction type
            <Select value={kind} onChange={(e) => change(e.target.value)}>
              {options({
                payment: "Payment or prepayment",
                refund: "Refund",
                credit: "Student credit",
                debit: "Extra charge",
              })}
            </Select>
          </label>
          <Amount name="amount" label="Amount, ₽" positive />
          {method}
          <label>
            Comment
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
          {Object.entries(l.info).map(([k, v]) =>
            v ? (
              <p key={k}>
                <b>{infoTitles[k] || k}</b> {v}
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
              Finish lesson
            </button>
          )}
          {select}
          <label>
            Date and time · {s.zone}
            <input
              required
              type="datetime-local"
              name="starts"
              defaultValue={start}
            />
          </label>
          <div className="stack" key={id}>
            <label>
              Subject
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
              <Amount name="price" label="Price, ₽" value={cost} />
              <Duration
                value={
                  l && l.pupil === id
                    ? l.duration
                    : (selected?.duration ?? s.duration)
                }
              />
            </div>
            <label>
              Topic
              <input name="topic" defaultValue={l?.info.topic} />
            </label>
            {!l?.id && (
              <label>
                Repeat weekly
                <Select name="repeat" defaultValue={1}>
                  <option value={1}>No repeat</option>
                  {Array.from({ length: 103 }, (_, i) => (
                    <option key={i} value={i + 2}>
                      {i + 2} wk.
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <Format info={info} />
            <label>
              Lesson plan
              <textarea name="plan" defaultValue={l?.info.plan} />
            </label>
          </div>
          {!!l?.id && (
            <label>
              Apply changes
              <Select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="one">This lesson</option>
                <option value="future">This and future lessons</option>
                <option value="all">All open lessons</option>
              </Select>
            </label>
          )}
        </>
      )}
      {type === "finish" && l && (
        <>
          <h3>
            {selected?.name} · {rub(cost)}
          </h3>
          {["result", "performance", "repeat", "homework"].map((k) => (
            <label key={k}>
              {infoTitles[k]}
              <input name={k} />
            </label>
          ))}
          <label className="check">
            <input type="checkbox" name="paid" />
            Payment received {rub(cost)}
          </label>
          {method}
          <Link target="_blank" href="/teacher/constructor">
            Assign via builder ↗
          </Link>
        </>
      )}
      <ErrorLine message={error} />
      {!done && (
        <button className="button primary" disabled={busy}>
          {type === "payment"
            ? "Record transaction"
            : type === "finish"
              ? "Complete lesson"
              : type === "lesson"
                ? "Save lesson"
                : "Save student"}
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
            Copy
          </button>
          {pending(l) && (
            <details>
              <summary>Cancellation or absence</summary>
              {["cancelled", "student_cancelled", "missed"].map((state) => (
                <button
                  type="button"
                  disabled={busy}
                  key={state}
                  className="button danger"
                  onClick={() => {
                    if (
                      confirm(
                        states[state] +
                          " · " +
                          (scope === "one"
                            ? "one lesson"
                            : "selected lessons") +
                          "?",
                      )
                    )
                      send({ action: "cancel", id: l.id, state, scope });
                  }}
                >
                  {states[state]}
                </button>
              ))}
            </details>
          )}
        </>
      )}
    </form>
  );
}
const infoTitles: Info = {
  plan: "Plan",
  topic: "Topic",
  format: "Format",
  link: "Meeting",
  result: "Covered in class?",
  performance: "Student performance?",
  repeat: "Review topics?",
  homework: "Homework",
};
function optionsFields(p?: Pupil) {
  return Object.entries({
    grade: "Grade",
    goal: "Goal",
    phone: "Student contact",
    parent: "Parent contact",
    tags: "Tags",
  }).map(([key, title]) => (
    <label key={key}>
      {title}
      <input name={key} defaultValue={p?.info[key]} />
    </label>
  ));
}

function PupilProfile(props: Tools & { p: Pupil; works: Work[] }) {
  const { data, p, open } = props;
  const lessons = data.lessons.filter((l) => l.pupil === p.id),
    entries = data.ledger.filter((e) => e.pupil === p.id);
  const count = lessons.filter((l) => l.state === "done").length;
  const next = lessons.find(
    (l) => pending(l) && Date.parse(l.starts) >= Date.now(),
  );
  const [tab, set] = useState(0);
  return (
    <div className="pupil-detail stack">
      <header className="pupil-title">
        <Initials p={p} />
        <div>
          <h3>{p.name}</h3>
          <span>
            {[p.subject, rub(p.rate) + " / " + p.duration + " min"]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        <button
          className="icon-btn"
          title="Edit"
          aria-label="Edit"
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
            Add lesson
          </button>
        )}
        <button className="button" onClick={() => open({ type: "payment", p })}>
          <Wallet size={16} />
          Record payment
        </button>
      </div>
      <div className="subtabs">
        {["Overview", "Lessons", "Finances", "Notes"].map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => set(i)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <PersonalInvite
            p={p}
            reload={props.reload}
            zone={data.settings.zone}
          />
          <div className="profile-summary">
            <h3>{balanceLabel(balance(entries, p.id))}</h3>
            <p>Lessons completed · {count}</p>
            <p>
              Received ·{" "}
              {rub(
                entries
                  .filter((e) => ["payment", "refund"].includes(e.kind))
                  .reduce((a, b) => a + b.amount, 0),
              )}
            </p>
            {next && (
              <p>
                Next lesson ·{" "}
                {dateLabel(local(next.starts, data.settings.zone))} at{" "}
                {local(next.starts, data.settings.zone).slice(11)}
              </p>
            )}
            {Object.entries({
              phone: "Contact",
              parent: "Parent",
              grade: "Grade",
              goal: "Goal",
              tags: "Tags",
              since: "Since",
            }).map(([k, v]) =>
              p.info[k] ? (
                <p key={k}>
                  {v} · {p.info[k]}
                </p>
              ) : null,
            )}
          </div>
        </>
      )}
      {tab === 1 && <LessonRows {...props} rows={lessons} dates />}
      {tab === 2 && <Entries data={data} rows={entries} />}
      {tab === 3 && <p>{p.info.notes || "No notes yet"}</p>}
    </div>
  );
}
