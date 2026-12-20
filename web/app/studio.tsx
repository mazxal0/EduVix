"use client";
import type { Translator } from "./messages";
import { useText } from "./language";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, X, Clock3, ArrowUpRight } from "lucide-react";
import { api, type Work } from "./model";
import {
  useData,
  useSession,
  useAction,
  ErrorLine,
  Heading,
  Loading,
} from "./ui";
import { WorkList } from "./learning";
import { Dashboard, Finance, People } from "./reports";
import {VideoSettings} from "./video";
import { Sandbox } from "./sandbox";
import plans from "../plans.json";
import { Leads } from "./leads";
import { TutorSettings } from "./tutor-settings";
import { Calendar } from "./calendar";
import { Editor, SettingsForm } from "./studio-forms";
import {
  type Studio,
  type Panel,
  type Tools,
  local,
  download,
} from "./studio-model";
const endpoint = "/teacher/studio";
export function TrialLink() {
  const tr = useText();
  const { data } =
    useData<Pick<Studio, "active" | "settings">>("/teacher/access");
  if (!data) return null;
  const s = data.settings;
  return (
    <Link className="trial" href="/teacher/settings" title={tr("Subscription")}>
      <Clock3 size={17} />
      <span>
        {!data.active ? tr("Access expired") : (s.plan ?? tr("Trial"))}
        <small>
          {tr("until")}{" "}
          {local(s.paid_until || s.trial_end, s.zone)
            .slice(0, 10)
            .split("-")
            .reverse()
            .join(".")}
        </small>
      </span>
    </Link>
  );
}
function Modal({
  title,
  children,
  close,
  center = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  center?: boolean;
}) {
  const tr = useText();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={center ? "sheet palette" : "sheet"}
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheet-body">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label={tr("Close")} onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Palette({
  pages,
  close,
}: {
  pages: string[][];
  close: () => void;
}) {
  const tr = useText();
  const { data } = useData<Studio>(endpoint);
  const [q, set] = useState("");
  const links = [
    ["students?new=pupil", tr("Add student")],
    ["schedule?new=lesson", tr("Create lesson")],
    ["finance?new=payment", tr("Log payment")],
    ["constructor", tr("Create homework")],
    ...pages,
    ...(data?.pupils.map((p) => ["students?pupil=" + p.id, p.name]) ?? []),
  ].filter(([, label]) => label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal title={tr("Quick actions")} close={close} center>
      <div className="form">
        <label>
          <input
            autoFocus
            aria-label={tr("Quick search")}
            value={q}
            placeholder={tr("Student, action or section")}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter")
                document
                  .querySelector<HTMLAnchorElement>(".palette nav a")
                  ?.click();
            }}
          />
        </label>
        <nav>
          {links.map(([href, label], i) => (
            <Link key={i} href={"/teacher/" + href} onClick={close}>
              <ArrowUpRight size={16} />
              {label}
            </Link>
          ))}
          {!links.length && tr("No results")}
        </nav>
      </div>
    </Modal>
  );
}
const titles = (tr: Translator): Record<string, string> => ({
  pupil: tr("Add student"),
  lesson: tr("Add lesson"),
  payment: tr("New transaction"),
  finish: tr("Finish lesson"),
  onboard: tr("Set up your workspace"),
  view: tr("Student record"),
});
function ReviewQueue({rows}:{rows:Work[]}){
 const tr=useText();
 const [filter,select]=useState("all");
 const [query,search]=useState("");
 const status=(w:Work)=>w.pending?"review":w.score===null?"open":"done";
 const found=rows.filter(w=>(w.student+" "+w.title).toLowerCase().includes(query.trim().toLowerCase()));
 return <>
 <input className="review-search" type="search" aria-label={tr("Student or assignment")} placeholder={tr("Student or assignment")} value={query} onChange={e=>search(e.target.value)}/>
 <div className="atelier-row">{[["all",tr("All")],["review",tr("Awaiting review")],["done",tr("Checked")],["open",tr("Not submitted")]].map(([key,title])=>
 <button key={key} aria-pressed={filter===key} onClick={()=>select(key)}>{title} · {found.filter(w=>key==="all"||status(w)===key).length}</button>)}</div>
 <WorkList role="teacher" rows={found.filter(w=>filter==="all"||status(w)===filter)}/>
 </>;
}

export function StudioPage({ section }: { section: string }) {
  const tr = useText();
  const [version, refresh] = useState(0);
  const state = useData<Studio>(endpoint, version);
  const [last, remember] = useState<Studio>();
  const data = state.data || last;
  const [panel, set] = useState<Panel>();
  const [message, notify] = useState("");
  const [offline, setOffline] = useState(false);
  const action = useAction();
  const request = useRef({ key: "", json: "" });
  const query = useSearchParams();
  const { user } = useSession();
  const work = useData<Work[]>(
    section==="homework"?"/teacher/reviews":["overview","students"].includes(section)?"/works":null,
  );
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 30000);
    const change = () => setOffline(!navigator.onLine);
    change();
    window.addEventListener("offline", change);
    window.addEventListener("online", change);
    return () => {
      clearInterval(id);
      window.removeEventListener("offline", change);
      window.removeEventListener("online", change);
    };
  }, []);
  useEffect(() => {
    if (state.data) remember(state.data);
  }, [state.data]);
  useEffect(() => {
    if (
      (section !== "students" && section !== "crm") ||
      (panel && panel.type !== "view")
    )
      return;
    const update = () => {
      if (!document.hidden) refresh((v) => v + 1);
    };
    window.addEventListener("focus", update);
    const timer = setInterval(update, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, [section, panel]);
  useEffect(() => {
    if (!data) return;
    const type = query.get("new"),
      p = data.pupils.find((p) => String(p.id) === query.get("pupil"));
    if (type && ["lesson", "payment", "pupil"].includes(type)) set({ type });
    else if (p) set({ type: "view", p });
    else if (query.has("welcome") && !data.settings.onboarded)
      set({ type: "onboard" });
    else return;
    window.history.replaceState(null, "", location.pathname);
  }, [query, data]);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => notify(""), 3600);
    return () => clearTimeout(id);
  }, [message]);
  if (!data)
    return state.error ? (
      <>
        <ErrorLine message={state.error} />
        <button className="button" onClick={() => refresh((v) => v + 1)}>
          {tr("Retry")}
        </button>
      </>
    ) : (
      <Loading />
    );
  const open = (p: Panel) => {
    action.clear();
    notify("");
    set(p);
  };
  const send: Tools["send"] = (body, next) =>
    void action.run(async () => {
      const json = JSON.stringify({
        ...body,
        revision: data.settings.revision,
      });
      if (request.current.json !== json)
        request.current = { json, key: crypto.randomUUID() };
      const res = await api<{ id?: number }>(endpoint, "POST", {
        ...JSON.parse(json),
        key: request.current.key,
      });
      const updated = await api<Studio>(endpoint);
      remember(updated);
      refresh((v) => v + 1);
      notify(
        body.action === "finish"
          ? tr("Lesson completed")
          : body.action === "payment"
            ? tr("Transaction recorded")
            : tr("Saved"),
      );
      set(
        next
          ? {
              ...next,
              p: updated.pupils.find((p) => p.id === res.id) ?? next.p,
            }
          : undefined,
      );
    });
  const reload = () => refresh((v) => v + 1);
  const tools = {
    data,
    open,
    send,
    reload,
    busy: action.busy,
    error: action.error,
  };
  const s = data.settings;
  return (
    <div className="studio">
      {offline && (
        <p role="alert" className="notice">
          {tr("Offline. Check your connection before saving.")}
        </p>
      )}
      {!data.active && (
        <p className="notice">
          {tr("Access expired. You can still view and")}{" "}
          <Link href="/teacher/settings">{tr("export")}</Link>.
        </p>
      )}
      <ErrorLine
        message={state.error || work.error || (!panel ? action.error : "")}
      />
      {section === "overview" && (
        <Dashboard
          {...tools}
          name={user.name}
          now={now}
          works={work.data ?? []}
        />
      )}
      {section === "crm" && <Leads {...tools} version={version} now={now} />}
      {section === "students" && <People {...tools} />}
      {section === "homework" && (
        <>
          <Heading
            title={tr("Review center")}
            action={
              <Link className="button primary" href="/teacher/constructor">
                <Plus size={18} />
                {tr("Create assignment")}
              </Link>
            }
          />
          {work.data ? (
            <section className="card">
              <ReviewQueue rows={work.data}/>
            </section>
          ) : (
            !work.error && <Loading />
          )}
        </>
      )}
      {section === "finance" && <Finance {...tools} now={now} />}
      {["schedule", "lessons"].includes(section) && (
        <Calendar {...tools} now={now} list={section === "lessons"} />
      )}
      {section === "settings" && (
        <>
          <Heading title={tr("Settings")} action={<Link className="button" href="/teacher/profile">{tr("Account settings")}</Link>}/>
          <div className="dash-grid">
            <section className="card">
              <SettingsForm {...tools} />
            </section>
            <div className="stack">
              <section className="card stack">
                <TutorSettings />
              </section>
              <VideoSettings/>
              <section className="card stack">
                <h2>{s.plan || tr("Trial")}</h2>
                <p>
                  {tr("Until")}{" "}
                  {local(s.paid_until || s.trial_end, s.zone).replace("T", " ")}{" "}
                  · {s.zone}
                </p>
                <label>
                  {tr("Image storage")} ·{" "}
                  {Math.ceil((data.media_bytes ?? 0) / 1048576)} /{" "}
                  {plans.find((p) => p.name === s.plan)?.storageMiB ?? 512}{" "}
                  {tr("MiB")}
                  <progress
                    style={{ width: "100%" }}
                    value={data.media_bytes ?? 0}
                    max={
                      (plans.find((p) => p.name === s.plan)?.storageMiB ??
                        512) * 1048576
                    }
                  />
                </label>
                <Link href="/#plans">{tr("View plans")}</Link>
                <Sandbox />
                <p className="muted">
                  {tr(
                    "Contact an administrator to renew. No automatic charges.",
                  )}
                </p>
              </section>
              <section className="card stack">
                <h2>{tr("Profile and data")}</h2>

                <button
                  className="button"
                  onClick={() =>
                    download(
                      JSON.stringify(data, null, 2),
                      "eduvix.json",
                      "application/json",
                    )
                  }
                >
                  {tr("Export journal JSON")}
                </button>
              </section>
            </div>
          </div>
        </>
      )}
      {panel && (
        <Modal
          key={panel.type + (panel.l?.id ?? "")}
          title={
            panel.type === "pupil" && panel.p
              ? tr("Edit student")
              : panel.type === "lesson" && panel.l
                ? tr("Lesson")
                : titles(tr)[panel.type]
          }
          close={() => {
            if (!action.busy) {
              set(undefined);
              action.clear();
            }
          }}
        >
          <Editor
            panel={
              panel.type === "view"
                ? {
                    ...panel,
                    p: data.pupils.find((p) => p.id === panel.p?.id) ?? panel.p,
                  }
                : panel
            }
            {...tools}
            works={work.data ?? []}
          />
        </Modal>
      )}
      {message && !panel && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </div>
  );
}
