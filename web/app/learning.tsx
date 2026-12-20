"use client";
import {calendarEvent} from "./lesson-calendar";
import {download} from "./studio-model";
import { noun } from "./messages";
import { useText } from "./language";

import {
  AttemptProgress,
  focusTask,
  useAttemptDraft,
} from "./attempt-progress";
import { Select } from "./select";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Braces, Calculator, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { api, day, mean, subjects } from "./model";
import { Builder } from "./builder";
import { AttemptComment } from "./attempt-comment";
import { AttemptSettings } from "./attempt-settings";
import { ProgressCharts } from "./progress-charts";
import { RichText, TaskEditor } from "./task-editor";
import { InvitePanel } from "./links";
import type { Role, Student, Subject, Task, Work, WorkDetail } from "./model";
import {
  Empty,
  ErrorLine,
  Heading,
  Loading,
  Metrics,
  useAction,
  useData,
  useSession,
} from "./ui";

type LearningRole = Exclude<Role, "admin">;
export function LearningPage({
  role,
  section,
  workId,
}: {
  role: LearningRole;
  section: string;
  workId?: string;
}) {
  const tr = useText();
  if (workId) return <WorkPage id={workId} role={role} />;
  if (section === "overview") return <Overview role={role} />;
  if (section === "tasks") return <TaskBank />;
  if (section === "constructor") return <Builder />;
  if (section === "students") return <Students />;
  if (section === "assignments") return <Assignments />;
  return <Analytics role={role} />;
}
function SubjectBadge({ subject }: { subject: Subject }) {
  const tr = useText();
  const Icon = subject === "cs" ? Braces : Calculator;
  return (
    <span className={"pill " + subject}>
      <Icon size={14} aria-hidden />
      {subjects(tr)[subject]}
    </span>
  );
}
function SubjectFilter({
  value,
  set,
}: {
  value: string;
  set: (v: string) => void;
}) {
  const tr = useText();
  return (
    <div className="filters" aria-label={tr("Subject")}>
      {[["", tr("All subjects")], ...Object.entries(subjects(tr))].map(
        ([key, label]) => (
          <button
            className="button"
            key={key}
            aria-pressed={key === value}
            onClick={() => set(key)}
          >
            {label}
          </button>
        ),
      )}
    </div>
  );
}
export function WorkList({ rows, role }: { rows: Work[]; role: LearningRole }) {
  const tr = useText();
  if (!rows.length) return <Empty>{tr("No assignments yet.")}</Empty>;
  return (
    <div className={role === "student" ? "work-grid" : "rows"}>
      {rows.map((w) => (
        <Link
          className={role === "student" ? "card work-card" : "row work-row"}
          key={w.id + "-" + (w.attempt_no ?? "current")}
          href={
            "/" +
            role +
            (role === "student" ? "/assignments/" : "/analytics/") +
            w.id +
            (w.attempt_no ? "?attempt=" + w.attempt_no : "")
          }
        >
          <div>
            <SubjectBadge subject={w.subject} />
            <h3>{w.title}</h3>
            <p className="muted">
              {role === "teacher" ? w.student + " · " : ""}
              {w.count} {noun(tr, "task", w.count)}
              {w.attempt_no ? " " + tr("· Attempt") + " " + w.attempt_no : ""}
              {w.due && " " + tr("· Due") + " " + day(w.due)}
            </p>
          </div>
          <span className={"pill " + (w.score !== null ? "success" : "")}>
            {w.score === null
              ? tr("Pending")
              : w.pending
                ? tr("Awaiting review")
                : w.score + " / " + w.total}
          </span>
          <ArrowUpRight size={18} aria-hidden />
        </Link>
      ))}
    </div>
  );
}
function StudentSchedule() {
  const tr = useText();
  const {data,error} = useData<{
    teacher:string; subject:string; remaining:number;
    lessons:{id:number; starts:string; subject:string; duration:number; link:string|null}[];
  }[]>("/student/schedule");
  if(error) return <ErrorLine message={error}/>;
  if(!data?.length) return null;
  return <section className="section" data-testid="student-schedule">
    <h2>{tr("Upcoming classes")} · {Intl.DateTimeFormat().resolvedOptions().timeZone}</h2>
    {data.map((group,i) => <article className="card" key={i}>
      <strong>{group.teacher} · {group.subject}</strong>
      <p>{tr("Prepaid lessons left")} · {group.remaining}</p>
      {!group.lessons.length && <small>{tr("No classes scheduled")}</small>}
      {group.lessons.map(l => <div className="class-slot" key={l.id}><div>
        <time dateTime={l.starts}>{new Date(l.starts).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</time>
        <small>{l.subject} · {l.duration} {tr("min")}</small></div><div className="actions">
        <button className="button" type="button" onClick={()=>download(calendarEvent(l,group.teacher),"lesson-"+l.id+".ics","text/calendar;charset=utf-8")}>{tr("Add to calendar")}</button>{" "}
        {l.link && <a className="button" href={l.link} target="_blank" rel="noopener noreferrer">{tr("Join class")}</a>}
      </div></div>)}
    </article>)}
  </section>;
}

function Overview({ role }: { role: LearningRole }) {
  const tr = useText();
  const { user } = useSession();
  const { data, error } = useData<Work[]>("/works");
  const student = role === "student";
  const rows = data ?? [];
  const submitted = rows.filter((w) => w.score !== null).length;
  return (
    <>
      <Heading
        tag={student ? tr("Student dashboard") : tr("Teacher dashboard")}
        title={
          student
            ? tr("Hello,") + " " + user.name.split(" ")[0] + "!"
            : tr("Overview")
        }
        action={
          <Link
            className="button primary"
            href={student ? "/student/assignments" : "/teacher/constructor"}
          >
            {student ? tr("My assignments") : tr("New assignment")}
          </Link>
        }
      />
      {error ? (
        <ErrorLine message={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Metrics
            items={[
              [student ? tr("Assigned to me") : tr("Assigned"), rows.length],
              [tr("Submitted"), submitted],
              [tr("Average score"), mean(rows)],
            ]}
          />
          {student && <StudentSchedule/>}
          <section className={student ? "section" : "card section"}>
            <h2>{student ? tr("Recent assignments") : tr("Recent work")}</h2>
            <WorkList rows={rows.slice(0, 4)} role={role} />
          </section>
        </>
      )}
    </>
  );
}
const blank: Task = {
  id: 0,
  subject: "cs",
  number: 1,
  title: "",
  prompt: "",
  answer: "",
  points: 1,
};
function TaskBank() {
  const tr = useText();
  const [filter, setFilter] = useState("");
  const [editing, edit] = useState<Task | null>(null);
  const [personal,mine]=useState(false);
  const [search, setSearch] = useState("");
  const [version, refresh] = useState(0);
  const { data, error } = useData<Task[]>("/teacher/tasks", version);
  const action = useAction();
  const list = data?.filter(
    (t) =>
      (!personal||!t.demo_key) && (!filter || t.subject === filter) &&
      (!search ||
        (t.title + " " + (t.topic ?? "") + " " + t.prompt)
          .toLocaleLowerCase(tr("en-GB"))
          .includes(search.toLocaleLowerCase(tr("en-GB")))),
  );
  return (
    <>
      <Heading
        tag={tr("Materials")}
        title={tr("Task bank")}
        action={
          <button
            className="button primary"
            onClick={() => {
              action.clear();
              edit({ ...blank, subject: (filter || "cs") as Subject });
            }}
          >
            <Plus size={17} aria-hidden />
            {tr("Add task")}
          </button>
        }
      />
      <SubjectFilter value={filter} set={setFilter} />
      <div className="bank-options"><label className="bank-search">
        {tr("Search")}
        <input
          type="search"
          placeholder={tr("Title or topic")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label><button className="button" aria-pressed={personal} onClick={()=>mine(!personal)}>{tr("My tasks")}</button></div>
      <ErrorLine message={error} />
      <ErrorLine message={action.error} />
      {editing && (
        <TaskEditor
          key={editing.id}
          task={editing}
          onCancel={() => edit(null)}
          onSave={(t) => {
            edit(null);
            setFilter(t.subject);
            refresh((v) => v + 1);
          }}
          onDelete={() => {
            edit(null);
            refresh((v) => v + 1);
          }}
        />
      )}
      {!list ? (
        !error && <Loading />
      ) : !list.length ? (
        <Empty>{tr("Add your first task for this subject.")}</Empty>
      ) : (
        <div className="stack library">
          {list.map((t) => (
            <article key={t.id} className="card">
              <div className="row">
                <div>
                  <SubjectBadge subject={t.subject} />
                  <h3>
                    № {t.number} · {t.title}
                  </h3>
                </div>
                <button
                  className="button"
                  onClick={() => {
                    action.clear();
                    edit(t);
                    window.scrollTo(0, 0);
                  }}
                >
                  {tr("Edit")}
                </button>
              </div>
              <p className="task-meta">
                {t.topic}
                {t.demo_key ? " " + tr("· Demo") : ""} · {t.points}{" "}
                {tr("pt. · ≈")} {t.estimate ?? 5} {tr("min.")}
              </p>
              <details>
                <summary>{tr("Question and answer")}</summary>
                <RichText text={t.prompt} media={t.media} />
                <p className="muted">
                  {tr("Answer")} {t.answer || tr("Manual grading")}
                </p>
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
function Students() {
  const tr = useText();
  const { data, error } = useData<Student[]>("/teacher/students");
  return (
    <>
      <Heading tag={tr("Group")} title={tr("Students")} />
      <InvitePanel />
      <ErrorLine message={error} />
      {!data ? (
        !error && <Loading />
      ) : !data.length ? (
        <Empty>{tr("Share an invitation to add students.")}</Empty>
      ) : (
        <div className="card">
          {data.map((s) => (
            <Link
              className="row work-row"
              key={s.id}
              href={"/teacher/analytics?student=" + s.id}
            >
              <div>
                <h3>{s.name}</h3>
                <p className="muted">
                  {s.email} {tr("· Submitted")} {s.completed} {tr("of")}{" "}
                  {s.assigned}
                </p>
              </div>
              <span className="pill success">
                {s.average === null ? "—" : s.average + "%"}
              </span>
              <ArrowUpRight size={18} aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
function Assignments() {
  const tr = useText();
  const [mode,changeMode]=useState("all");
  const [filter, setFilter] = useState("");
  const { data, error } = useData<Work[]>("/works");
  return (
    <>
      <Heading title={tr("My assignments")} />
      <SubjectFilter value={filter} set={setFilter} />
      <ErrorLine message={error} />
      {data&&<div className="atelier-row">{[["all",tr("All")],["todo",tr("To do")],["done",tr("Submitted")]].map(([key,title])=><button key={key} aria-pressed={mode===key} onClick={()=>changeMode(key)}>{title}</button>)}</div>}
      {data ? (
        <WorkList
          rows={data.filter((w) => (!filter || w.subject === filter)&&(mode==="all"||(mode==="todo")===(w.score===null)))}
          role="student"
        />
      ) : (
        !error && <Loading />
      )}
    </>
  );
}
function Traffic() {
  const t = useText();
  const { data, error } =
    useData<{ day: string; source: string; views: number; bookings: number }[]>(
      "/teacher/traffic",
    );
  if (error) return <ErrorLine message={error} />;
  if (!data?.length) return null;
  const views = data.reduce((n, r) => n + r.views, 0),
    booked = data.reduce((n, r) => n + r.bookings, 0);
  return (
    <details className="card" style={{ marginBottom: 20 }}>
      <summary>
        {t("Tutor page · 30 days")} · {t("Page views")} {views} ·{" "}
        {t("Bookings")} {booked} ·{" "}
        {views
          ? new Intl.NumberFormat(t("en-GB"), {
              style: "percent",
              maximumFractionDigits: 1,
            }).format(booked / views)
          : "—"}
      </summary>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", textAlign: "left" }}>
          <thead>
            <tr>
              {[t("Date"), t("Source"), t("Page views"), t("Bookings")].map(
                (s) => (
                  <th key={s}>{s}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.day + r.source}>
                <td>
                  {new Date(r.day + "T12:00").toLocaleDateString(t("en-GB"))}
                </td>
                <td>{r.source || t("Untagged")}</td>
                <td>{r.views}</td>
                <td>{r.bookings}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
function Analytics({ role }: { role: LearningRole }) {
  const tr = useText();
  const [filter, setFilter] = useState("");
  const [student, setStudent] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (new URLSearchParams(window.location.search).get("student") ?? ""),
  );
  const teacher = role === "teacher";
  const group = useData<Student[]>(teacher ? "/teacher/students" : null);
  const query = new URLSearchParams();
  if (filter) query.set("subject", filter);
  if (student) query.set("student", student);
  const { data, error } = useData<Work[]>("/analytics?" + query.toString());
  const done = data?.filter((w) => w.score !== null) ?? [];
  return (
    <>
      <Heading title={teacher ? tr("Analytics") : tr("My progress")} />
      {teacher && <Traffic />}
      <SubjectFilter value={filter} set={setFilter} />
      {teacher && (
        <label className="filter-select">
          {tr("Student")}
          <Select value={student} onChange={(e) => setStudent(e.target.value)}>
            <option value="">{tr("All students")}</option>
            {group.data?.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
      )}
      <ErrorLine message={error || group.error} />
      {data ? (
        <>
          <Metrics
            items={[
              [
                teacher ? tr("Filtered attempts") : tr("My attempts"),
                data.length,
              ],
              [tr("Submitted"), done.length],
              [tr("Average score"), mean(data)],
            ]}
          />
          <ProgressCharts rows={data} />
          <div className="card subject-summary">
            <h2>{tr("By subject")}</h2>
            {Object.entries(subjects(tr))
              .filter(([key]) => !filter || key === filter)
              .map(([key, label]) => {
                const result = mean(done.filter((w) => w.subject === key));
                return (
                  <div key={key}>
                    <div className="row">
                      <span>{label}</span>
                      <strong>{result}</strong>
                    </div>
                    <div className="track">
                      <div style={{ width: result === "—" ? "0%" : result }} />
                    </div>
                  </div>
                );
              })}
          </div>
          <section className={teacher ? "card section" : "section"}>
            <h2>{tr("Submissions")}</h2>
            <WorkList rows={done} role={role} />
          </section>
        </>
      ) : (
        !error && <Loading />
      )}
    </>
  );
}
type AttemptSummary = {
  attempt_no: number;
  score: number;
  total: number;
  pending: boolean;
  submitted_at: string;
};
function WorkPage({ id, role }: { id: string; role: LearningRole }) {
  const tr = useText();
  const [version, refresh] = useState(0);
  const [selected, select] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (new URLSearchParams(window.location.search).get("attempt") ?? ""),
  );
  const history = useData<AttemptSummary[]>(
    "/works/" + id + "/history",
    version,
  );
  const { data, error } = useData<WorkDetail>(
    "/works/" + id + (selected ? "?attempt=" + selected : ""),
    version,
  );
  if (error) return <ErrorLine message={error} />;
  if (!data) return <Loading />;
  return (
    <>
      {role === "teacher" && (
        <AttemptSettings
          key={data.max_attempts + data.feedback}
          path={"/teacher/works/" + id + "/settings"}
          maxAttempts={data.max_attempts}
          feedback={data.feedback}
          onSaved={() => refresh((v) => v + 1)}
        />
      )}
      <div className="attempt-toolbar">
        <label>
          {tr("View attempt")}
          <Select
            aria-label={tr("View attempt")}
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">
              {tr("Current attempt ·")} {data.current_attempt} /{" "}
              {data.max_attempts}
            </option>
            {history.data?.map((a) => (
              <option value={a.attempt_no} key={a.attempt_no}>
                {tr("Attempt")} {a.attempt_no} · {a.score} / {a.total}
                {a.pending ? " " + tr("· Awaiting review") : ""}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <ErrorLine message={history.error} />
      <WorkContent
        key={
          data.id +
          "-" +
          (data.attempt_no ?? data.current_attempt) +
          "-" +
          (data.score !== null)
        }
        data={data}
        role={role}
        onUpdate={(reset) => {
          if (reset) select("");
          refresh((v) => v + 1);
        }}
      />
    </>
  );
}

function WorkContent({
  data,
  role,
  onUpdate,
}: {
  data: WorkDetail;
  role: LearningRole;
  onUpdate: (reset?: boolean) => void;
}) {
  const tr = useText();
  const action = useAction();
  const { user } = useSession();
  const [now, setNow] = useState(Date.now);
  const student = role === "student";
  const review = data.score !== null;
  const [graded,showSaved]=useState(false);
  const waiting = student && !review && data.minutes > 0 && !data.started_at;
  const remaining = data.ends_at
    ? Math.max(0, Math.ceil((Date.parse(data.ends_at) - now) / 1000))
    : null;
  const expired = student && !review && remaining === 0;
  const storageKey =
    "vektor-work:" + user.id + ":" + data.id + ":" + data.current_attempt;
  const {
    answers: draft,
    missing,
    update: setAnswer,
    clear,
    storageFailed,
  } = useAttemptDraft(storageKey, data.tasks.length, student && !review);
  useEffect(() => {
    if (!student || review || !data.ends_at) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [student, review, data.ends_at]);

  return (
    <>
      <Link
        className="back"
        href={student ? "/student/assignments" : "/teacher/analytics"}
      >
        {tr("← Back to assignments")}
      </Link>
      <Heading
        tag={subjects(tr)[data.subject]}
        title={data.title}
        subtitle={
          (student
            ? tr("Independent practice")
            : tr("Student:") + " " + data.student) +
          (data.due ? " " + tr("· Due") + " " + day(data.due) : "")
        }
      />
      <p className="muted">
        {tr("Attempt")} {data.attempt_no ?? data.current_attempt} {tr("of")}{" "}
        {data.max_attempts} ·{" "}
        {data.feedback === "each"
          ? tr("Solutions after submission")
          : data.feedback === "last"
            ? tr("Solutions after last attempt")
            : tr("Solutions hidden")}
      </p>
      {student &&
        data.current_attempt < data.max_attempts &&
        (review || expired) &&
        (!data.attempt_no || data.attempt_no === data.current_attempt) && (
          <button
            className="button"
            disabled={action.busy}
            onClick={() => {
              if (confirm(tr("Start a new attempt? The timer will restart.")))
                void action.run(async () => {
                  await api("/works/" + data.id + "/retry", "POST", {
                    attempt: data.current_attempt,
                  });
                  onUpdate(true);
                });
            }}
          >
            {tr("New attempt")}
          </button>
        )}
      {waiting && (
        <section className="card form">
          <h2>
            {tr("Time limit")} {data.minutes} {tr("min.")}
          </h2>
          <p>
            {tr(
              "The timer starts when you press the button. Refreshing will not reset it.",
            )}
          </p>
          <button
            className="button primary"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api("/works/" + data.id + "/start", "POST", {
                  attempt: data.current_attempt,
                });
                onUpdate();
              })
            }
          >
            {tr("Get started")}
          </button>
        </section>
      )}
      {student && !review && remaining !== null && (
        <div className={"exam-clock " + (remaining < 60 ? "urgent" : "")}>
          <span>{expired ? tr("Time is up") : tr("Remaining")}</span>
          <strong>
            {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, "0")}
          </strong>
        </div>
      )}
      {data.instructions && (
        <details className="work-brief" open>
          <summary>{tr("Before you start")}</summary>
          <RichText text={data.instructions} />
        </details>
      )}
      {student && !waiting && !expired && !review && (
        <AttemptProgress
          count={data.tasks.length}
          missing={missing}
          storageFailed={storageFailed}
        />
      )}
      {review && (
        <p className="notice" role="status">
          {data.pending
            ? tr("Awaiting review. Provisional score")
            : tr("Result")}
          : {data.score} / {data.total} {noun(tr, "point", data.total ?? 0)}
        </p>
      )}
      {review && (
        <AttemptComment
          role={role}
          workId={data.id}
          attempt={data.attempt_no ?? data.current_attempt}
          value={data.teacher_comment ?? ""}
          onSaved={() => onUpdate()}
        />
      )}
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void action.run(async () => {
            if (student && !review && !expired && !waiting) {
              if (
                missing.length &&
                !confirm(
                  tr("en-GB") === "ru-RU"
                    ? "Пропущено заданий: " +
                        missing.length +
                        ". Сдать работу? Нажмите «Отмена», чтобы перейти к первому пропуску."
                    : `You have ${missing.length} unanswered ${missing.length === 1 ? "task" : "tasks"}. Submit anyway? Cancel to review the first blank.`,
                )
              ) {
                focusTask(missing[0]);
                return;
              }
              await api("/works/" + data.id + "/submit", "POST", {
                attempt: data.current_attempt,
                answers: data.tasks.map((_, i) => draft[i] ?? ""),
              });
              clear();
            } else if (!student && review) {
              await api(
                "/teacher/works/" +
                  data.id +
                  "/review?attempt=" +
                  (data.attempt_no ?? data.current_attempt),
                "PUT",
                {
                  points: data.tasks.map((_, i) => Number(f.get("points" + i))),
                  comments:data.tasks.map((_,i)=>String(f.get("feedback"+i)??"").trim()),
                },
              );
              showSaved(true);
            } else return;
            onUpdate();
          });
        }}
      >
        {data.tasks.map((t, i) => (
          <article
            className="card question"
            id={"task-" + i}
            style={{ scrollMarginTop: 80 }}
            key={t.id}
          >
            <div className="row">
              <span className="question-number">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h2>
                № {t.number} · {t.title}
              </h2>
              <span className="pill">
                {t.format === "extended" && review
                  ? data.pending
                    ? tr("Manual grading")
                    : (data.manual_points?.[i] ?? 0) + " / " + t.points
                  : review
                    ? data.marks?.[i]
                      ? tr("Correct")
                      : tr("Incorrect")
                    : t.points + " " + noun(tr, "point", t.points)}
              </span>
            </div>
            <RichText text={t.prompt} media={t.media} />
            {student && !waiting && !review && (
              <label>
                {tr("Answer")} {i + 1}
                {t.format === "extended" ? (
                  <textarea
                    maxLength={5000}
                    readOnly={expired}
                    value={draft[i] ?? ""}
                    onChange={(e) => setAnswer(i, e.target.value)}
                  />
                ) : (
                  <input
                    maxLength={2000}
                    autoComplete="off"
                    placeholder={
                      t.format === "sequence"
                        ? tr("For example: 12; 34; 56")
                        : undefined
                    }
                    readOnly={expired}
                    value={draft[i] ?? ""}
                    onChange={(e) => setAnswer(i, e.target.value)}
                  />
                )}
              </label>
            )}
            {review && (
              <div>
                <b>{tr("Student answer")}</b>
                <RichText text={data.answers?.[i] || "—"} />
              </div>
            )}
            {t.answer && (
              <p className="muted">
                {tr("Expected answer:")} {t.answer}
              </p>
            )}
            {t.solution && (
              <details>
                <summary>{tr("Solution and criteria")}</summary>
                <RichText text={t.solution} />
              </details>
            )}
            {student && review && data.task_comments?.[i] && <blockquote className="answer-note"><b>{tr("Teacher feedback")}</b><p>{data.task_comments[i]}</p></blockquote>}
            {!student && review && <label>{tr("Feedback on answer")} {i+1}
              <textarea name={"feedback"+i} maxLength={1500} rows={2} defaultValue={data.task_comments?.[i]??""} onChange={()=>showSaved(false)}/>
            </label>}
            {!student && review && t.format === "extended" && (
              <label>
                {tr("Task score")} {i + 1}
                <input
                  type="number"
                  name={"points" + i} onChange={()=>showSaved(false)}
                  min="0"
                  max={t.points}
                  defaultValue={data.manual_points?.[i]}
                  required
                />
              </label>
            )}
          </article>
        ))}
        <ErrorLine message={action.error} />
        {student && !review && !waiting && (
          <button className="button primary" disabled={action.busy || expired}>
            {tr("Submit assignment")}
          </button>
        )}
        {!student && review && (
          <button className="button primary" disabled={action.busy}>
            {graded?tr("Saved"):tr("Save review")}
          </button>
        )}
      </form>
    </>
  );
}
