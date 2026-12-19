import {useText} from "./language";
import {Select} from "./select";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Heading } from "./ui";
import { LessonRows } from "./reports";
import {
  type Tools,
  type Lesson,
  local,
  mins,
  pending,
  pupil,
  clock,
  shift,
  dateLabel,
  range,
  states,
} from "./studio-model";

export function Calendar(props: Tools & { now: number; list: boolean }) {
 const tr=useText();
  const { data, now, open, send, busy, list } = props,
    s = data.settings,
    z = s.zone;
  const stamp = local(now, z),
    today = stamp.slice(0, 10);
  const [day, set] = useState(today),
    [mode, choose] = useState(
      list ? "list" : window.innerWidth < 750 ? "day" : "week",
    );
  const [id, select] = useState(0),
    [subject, filter] = useState(""),
    [status, statusSet] = useState("");
  const [drag, dragging] = useState<{ l: Lesson; resize: boolean }>();
  const [undo, setUndo] = useState<{ l: Lesson; revision: number }>();
  const month = mode === "month",
    single = mode === "day",
    agenda = mode === "list";
  const first = month ? day.slice(0, 8) + "01" : day;
  const start = single
    ? day
    : shift(first, -((new Date(first).getUTCDay() + 6) % 7));
  const length = single ? 1 : month ? 42 : mode === "work" ? 5 : 7;
  const days = Array.from({ length }, (_, i) => shift(start, i));
  const rows = data.lessons.filter(
    (l) =>
      (!id || id === l.pupil) &&
      (!subject || subject === l.subject) &&
      (!status || status === l.state),
  );
  const byDay = (d: string) =>
    rows.filter((l) => local(l.starts, z).startsWith(d));
  const timed = rows.filter(
    (l) =>
      days.includes(local(l.starts, z).slice(0, 10)) &&
      (pending(l) || l.state === "done"),
  );
  const min = Math.min(
    s.day_start * 60,
    ...timed.map((l) => Math.floor(mins(local(l.starts, z)) / 60) * 60),
  );
  const max = Math.min(
    1440,
    Math.max(
      s.day_end * 60,
      ...timed.map(
        (l) => Math.ceil((mins(local(l.starts, z)) + l.duration) / 60) * 60,
      ),
    ),
  );
  const slots = Array.from(
    { length: (max - min) / s.step },
    (_, i) => min + i * s.step,
  );
  const height = s.step === 15 ? 26 : s.step === 30 ? 36 : 62;
  const relative = (v: number) => ((v - min) * height) / s.step;
  function change(n: number) {
    set(
      month
        ? new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1 + n, 1))
            .toISOString()
            .slice(0, 10)
        : shift(day, n * (single ? 1 : 7)),
    );
  }
  function move(l: Lesson, starts: string, duration: number) {
    send({
      action: "lesson",
      id: l.id,
      scope: "one",
      starts,
      duration,
      subject: l.subject,
      info: l.info,
      price: l.price,
      pupil: l.pupil,
    });
  }
  const add = (date: string) =>
    open({ type: "lesson", p: pupil(data, id), date });
  const monthName = new Date(day).toLocaleDateString(tr("en-GB"), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <>
      <Heading
        title={list ? tr("Lessons") : tr("Schedule")}
        subtitle={z}
        action={
          <button
            className="button primary"
            onClick={() => add(day + "T" + clock(s.day_start * 60))}
          >
            <Plus size={18} />
            {tr("Add lesson")}
          </button>
        }
      />
      <div className="toolbar">
        {!agenda && (
          <>
            <button
              className="icon-btn"
              aria-label={tr("Back")}
              onClick={() => change(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button className="button" onClick={() => set(today)}>
              {tr("Today")}
            </button>
            <button
              className="icon-btn"
              aria-label={tr("Next")}
              onClick={() => change(1)}
            >
              <ChevronRight size={18} />
            </button>
            <b>{monthName}</b>
          </>
        )}
        <Select
          aria-label={tr("Calendar view")}
          value={mode}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="day">{tr("Day")}</option>
          <option value="week">{tr("Week")}</option>
          <option value="work">{tr("Weekdays")}</option>
          <option value="month">{tr("Month")}</option>
          <option value="list">{tr("List")}</option>
        </Select>
        <Select searchable
          aria-label={tr("Choose student")}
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
        <Select
          aria-label={tr("Subject")}
          value={subject}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">{tr("All subjects")}</option>
          {Array.from(new Set(data.lessons.map((l) => l.subject))).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        {agenda && (
          <Select
            aria-label={tr("Lesson status")}
            value={status}
            onChange={(e) => statusSet(e.target.value)}
          >
            <option value="">{tr("All statuses")}</option>
            {Object.entries(states(tr)).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </Select>
        )}
        {undo && s.revision === undo.revision && (
          <button
            className="button"
            disabled={busy}
            onClick={() => {
              move(undo.l, local(undo.l.starts, z), undo.l.duration);
              setUndo(undefined);
            }}
          >
            {tr("Undo move")}
          </button>
        )}
      </div>
      {agenda ? (
        <div className="card">
          <LessonRows {...props} rows={rows} dates />
        </div>
      ) : month ? (
        <div className="month">
          {days.map((d, i) => (
            <div key={d} className={d === today ? "today" : ""}>
              <button
                className="bare"
                onClick={() => {
                  set(d);
                  choose("day");
                }}
              >
                {i < 7 && dateLabel(d).slice(0, 2) + " "}
                {d.slice(8)}
              </button>
              {byDay(d).map((l) => (
                <button
                  className="tiny"
                  key={l.id}
                  onClick={() => open({ type: "lesson", l })}
                >
                  {local(l.starts, z).slice(11)} {pupil(data, l.pupil).name}
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="cal-scroll">
          <div
            className="calendar"
            style={{
              gridTemplateColumns:
                "56px repeat(" + length + ",minmax(114px,1fr))",
            }}
          >
            <div>
              <div className="cal-title" />{" "}
              {slots.map((t) => (
                <div key={t} style={{ height }} className="times">
                  {clock(t)}
                </div>
              ))}
            </div>
            {days.map((d) => (
              <div key={d}>
                <button
                  className={"cal-title " + (today === d ? "today" : "")}
                  onClick={() => {
                    set(d);
                    choose("day");
                  }}
                >
                  {dateLabel(d)}
                </button>
                <div
                  style={{ position: "relative" }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!drag || busy) return;
                    const { l, resize } = drag,
                      at = local(l.starts, z),
                      t =
                        min +
                        Math.floor(
                          (e.clientY -
                            e.currentTarget.getBoundingClientRect().top) /
                            height,
                        ) *
                          s.step;
                    if (
                      resize &&
                      (d !== at.slice(0, 10) || t + s.step <= mins(at))
                    )
                      return;
                    setUndo({ l, revision: s.revision + 1 });
                    move(
                      l,
                      resize ? at : d + "T" + clock(t),
                      resize ? t + s.step - mins(at) : l.duration,
                    );
                  }}
                >
                  {slots.map((t) => (
                    <button
                      className="slot"
                      key={t}
                      aria-label={(tr("Add") + " ") + d + " " + clock(t)}
                      style={{ height }}
                      onClick={() => add(d + "T" + clock(t))}
                    />
                  ))}
                  {timed
                    .filter((l) => local(l.starts, z).startsWith(d))
                    .map((l) => {
                      const p = pupil(data, l.pupil),
                        at = mins(local(l.starts, z));
                      return (
                        <button
                          className={"block " + l.state}
                          title={
                            p.name + " · " + range(l, z) + " · " + l.subject
                          }
                          key={l.id}
                          style={{
                            top: relative(at),
                            height: Math.max(
                              18,
                              (Math.min(max - at, l.duration) * height) /
                                s.step -
                                1,
                            ),
                            borderColor: p.info.color || "var(--accent)",
                          }}
                          onClick={() => open({ type: "lesson", l })}
                          draggable={pending(l)}
                          onDragStart={(e) => {
                            if (e.target === e.currentTarget)
                              dragging({ l, resize: false });
                          }}
                          onDragEnd={() => dragging(undefined)}
                        >
                          <b>{p.name}</b>
                          <span>{range(l, z)}</span>
                          <span>{l.subject}</span>
                          {pending(l) && (
                            <i
                              draggable
                              onDragStart={() => dragging({ l, resize: true })}
                              title={tr("Change duration")}
                            />
                          )}
                        </button>
                      );
                    })}
                  {d === today && mins(stamp) >= min && mins(stamp) < max && (
                    <div
                      className="now-line"
                      style={{ top: relative(mins(stamp)) }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
