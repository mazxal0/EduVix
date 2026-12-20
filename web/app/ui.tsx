"use client";
import type { Translator } from "./messages";
import { useText, LanguageSwitch } from "./language";

import { Select } from "./select";
import { AccountLink, Verify } from "./mail";
import { StudioPage, Palette, TrialLink } from "./studio";
import {
  Inbox,
  CalendarDays,
  Wallet,
  Settings,
  Search,
  Plus,
  Clock3,
  PanelLeft,
  HelpCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Menu,
  UsersRound,
  Workflow,
  X,
} from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { APIError, api, labels } from "./model";
import type { Role, User } from "./model";
import { AdminPage } from "./admin";
import { LearningPage } from "./learning";

const navigation = (tr: Translator) =>
  ({
    teacher: [
      ["overview", tr("Home"), LayoutGrid],
      ["schedule", tr("Schedule"), CalendarDays],
      ["students", tr("Students"), UsersRound],
      ["lessons", tr("Lessons"), Clock3],
      ["homework", tr("Review center"), ClipboardList],
      ["constructor", tr("Builder"), Workflow],
      ["tasks", tr("Task bank"), BookOpen],
      ["crm", tr("Leads"), Inbox],
      ["finance", tr("Finances"), Wallet],
      ["analytics", tr("Analytics"), ChartNoAxesColumn],
      ["settings", tr("Settings"), Settings],
    ],
    student: [
      ["overview", tr("My overview"), LayoutGrid],
      ["assignments", tr("My assignments"), ClipboardList],
      ["progress", tr("My progress"), Activity],
    ],
    admin: [
      ["overview", tr("Activity"), ChartNoAxesColumn],
      ["users", tr("Users"), UsersRound],
    ],
  }) as const;

const Session = createContext<{
  user: User;
  update: (user: User) => void;
} | null>(null);
export function useSession() {
  return useContext(Session)!;
}

export function useData<T>(
  path: string | null,
  version = 0,
): { data?: T; error?: string; status?: number } {
  const locale = useText()("en-GB");
  const [state, setState] = useState<{
    path: string | null;
    version: number;
    data?: T;
    error?: string;
    status?: number;
  }>({ path: null, version: -1 });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, "GET", undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ path, version, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            path,
            version,
            error: error.message,
            status: error instanceof APIError ? error.status : undefined,
          });
      });
    return () => controller.abort();
  }, [path, version, locale]);
  return state.path === path && state.version === version ? state : {};
}

export function useAction() {
  const tr = useText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : tr("Action failed"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run, clear: () => setError("") };
}

export function ErrorLine({ message }: { message?: string }) {
  return message ? (
    <p className="notice error" role="alert">
      {message}
    </p>
  ) : null;
}
export function Loading() {
  const tr = useText();
  return (
    <p className="notice skeleton" role="status">
      {tr("Loading…")}
    </p>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <ClipboardCheck size={24} aria-hidden />
      <p>{children}</p>
    </div>
  );
}
export function Heading({
  tag,
  title,
  subtitle,
  action,
}: {
  tag?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="heading">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
export function Metrics({ items }: { items: [string, string | number][] }) {
  return (
    <div className="metrics">
      {items.map(([label, value], i) => (
        <article className="card metric" key={label}>
          <span className="tile">
            {i % 3 === 0 ? (
              <ClipboardList />
            ) : i % 3 === 1 ? (
              <Activity />
            ) : (
              <GraduationCap />
            )}
          </span>
          <strong>{value}</strong>
          <span>{label}</span>
        </article>
      ))}
    </div>
  );
}
import { Privacy } from "./privacy";
import { Factor } from "./factor";

import { LegalCheck } from "./legal/check";
function Brand() {
  const tr = useText();
  return (
    <Link href="/" className="brand" aria-label={tr("EduVix — home")}>
      <img src="/icon.svg" width="36" height="36" alt="" />
      <span>
        <strong>EduVix</strong>
      </span>
    </Link>
  );
}

export function Login({
  next,
  initialRegistration = false,
}: {
  next?: string;
  initialRegistration?: boolean;
}) {
  const tr = useText();
  const [mode, change] = useState("");
  useEffect(() => {
    const type = location.hash.slice(1).split("=")[0];
    if (["reset", "verify"].includes(type)) change(type);
  }, []);
  const [factor, askFactor] = useState(false);
  const [register, setRegister] = useState(initialRegistration);
  const router = useRouter();
  const action = useAction();
  useEffect(() => {
    if (register)
      void api("/visit", "POST", { event: "registration_started" }).catch(
        () => {},
      );
  }, [register]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    void action.run(async () => {
      let user: User;
      try {
        user = await api<User>(register ? "/register" : "/login", "POST", {
          ...fields,
          ...(next?.startsWith("/join/") && register
            ? { invite: next.split("/")[2] }
            : {}),
        });
      } catch (e) {
        if (e instanceof APIError && e.status === 428) {
          askFactor(true);
          return;
        }
        throw e;
      }
      router.replace(
        next ??
          (register && user.role === "teacher"
            ? "/teacher?welcome=1"
            : "/" + user.role),
      );
    });
  }
  return (
    <main className="login">
      <div className="login-art">
        <Brand />
        <div>
          <h1>
            {tr("Time for")}
            <br />
            {tr("students")}
            <span>.</span>
          </h1>
          <p>{tr("Manage lessons, grading and payments together.")}</p>
        </div>
        <Link href="/faq" className="issue">
          {tr("Help ↗")}
        </Link>
      </div>
      <div className="login-body">
        <LanguageSwitch />
        {mode ? (
          <AccountLink
            mode={mode}
            back={() => {
              change("");
              setRegister(false);
            }}
          />
        ) : (
          <form className="form" onSubmit={submit}>
            <div>

              <h2>
                {register ? tr("Create account") : tr("Sign in to EduVix")}
              </h2>
            </div>
            {register && (
              <>
                <label>
                  {tr("Name")}
                  <input name="name" required maxLength={80} />
                </label>
                <label>
                  {tr("Role")}
                  <Select
                    name="role"
                    defaultValue={next ? "student" : "teacher"}
                  >
                    <option value="student">{tr("Student")}</option>
                    {!next && <option value="teacher">{tr("Teacher")}</option>}
                  </Select>
                </label>
              </>
            )}
            <label>
              {tr("Email")}
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              {tr("Password")}
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={register ? 10 : undefined}
                required
              />
            </label>
            {factor && !register && (
              <label>
                {tr("Authenticator or recovery code")}
                <input
                  autoFocus
                  required
                  autoComplete="one-time-code"
                  name="code"
                  maxLength={16}
                />
              </label>
            )}
            {register && <LegalCheck kind="terms" />}
            <ErrorLine message={action.error} />
            <button className="button primary" disabled={action.busy}>
              {register ? tr("Register") : tr("Sign in")}{" "}
              <ArrowRight size={18} aria-hidden />
            </button>
            <button
              className="button"
              type="button"
              onClick={() => {
                action.clear();
                askFactor(false);
                setRegister(!register);
              }}
            >
              {register ? tr("Already registered") : tr("Create account")}
            </button>
            {!register && (
              <button
                type="button"
                className="bare"
                onClick={() => change("forgot")}
              >
                {tr("Forgot password?")}
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}

export function Workspace({
  role,
  section,
  workId,
}: {
  role: Role;
  section: string;
  workId?: string;
}) {
  const tr = useText();
  const router = useRouter();
  const session = useData<User>("/me");
  const [saved, setSaved] = useState<User>();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [palette, show] = useState(false);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (role === "teacher" && (e.ctrlKey || e.metaKey) && e.code === "KeyK") {
        e.preventDefault();
        setOpen(false);
        show((v) => !v);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [role]);
  const drawer = useRef<HTMLDialogElement>(null);
  const logout = useAction();
  const user = saved ?? session.data;
  useEffect(() => {
    if (session.status === 401) router.replace("/login");
  }, [session.status, router]);
  useEffect(() => {
    if (user && user.role !== role) router.replace("/" + user.role);
  }, [user, role, router]);
  useEffect(() => {
    if (!user) return;
    const m = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        user.theme === "system" ? (m.matches ? "dark" : "light") : user.theme;
    };
    apply();
    try {
      localStorage.setItem("theme", user.theme);
    } catch {}
    m.addEventListener("change", apply);
    return () => m.removeEventListener("change", apply);
  }, [user]);
  useEffect(() => {
    const dialog = drawer.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  if (session.error)
    return (
      <main className="gate">
        <ErrorLine message={session.error} />
        <Link className="button" href="/login">
          {tr("Back to sign in")}
        </Link>
      </main>
    );
  if (!user || user.role !== role)
    return (
      <main className="gate">
        <Loading />
      </main>
    );

  const links = (onNavigate?: () => void) => (
    <>
      <Brand />
      {role === "teacher" && (
        <button
          className="side-link finder"
          onClick={() => {
            onNavigate?.();
            show(true);
          }}
          title={tr("Search")}
        >
          <Search size={18} />
          <span>{tr("Search")}</span>
          <kbd>Ctrl K</kbd>
        </button>
      )}

      <nav aria-label={tr("Main navigation")}>
        {navigation(tr)[role].map(([slug, label, Icon]) => (
          <Link
            key={slug}
            data-start={role==="teacher" && ["homework","crm"].includes(slug)||undefined}
            data-section={slug}
            title={label}
            href={"/" + role + "/" + slug}
            aria-current={section === slug ? "page" : undefined}
            onClick={onNavigate}
          >
            <Icon size={19} aria-hidden />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      <div className="side-foot">
        {role === "teacher" && <TrialLink />}
        <Link
          className="identity"
          href={"/" + role + "/profile"}
          aria-label={
            tr("Profile:") + " " + user.name + ", " + labels(tr)[role]
          }
          aria-current={section === "profile" ? "page" : undefined}
          onClick={onNavigate}
        >
          <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <span>
            <b>{user.name}</b>
            <small>{labels(tr)[role]}</small>
          </span>
        </Link>
        <button
          type="button"
          className="side-link"
          title={tr("Sign out")}
          disabled={logout.busy}
          onClick={() =>
            void logout.run(async () => {
              await api("/logout", "POST");
              try {
                for (const key of Object.keys(localStorage))
                  if (
                    key === "vektor-builder:" + user.id ||
                    key.startsWith("vektor-work:" + user.id + ":")
                  )
                    localStorage.removeItem(key);
              } catch {}

              router.replace("/login");
            })
          }
        >
          <LogOut size={19} aria-hidden />
          <span>{tr("Sign out")}</span>
        </button>
        <ErrorLine message={logout.error} />
      </div>
    </>
  );
  return (
    <Session.Provider value={{ user, update: setSaved }}>
      <div className={"workspace " + role + (collapsed ? " collapsed" : "")}>
        <aside className="sidebar">{links()}</aside>
        <button
          className="menu-toggle"
          type="button"
          aria-label={tr("Menu")}
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Menu size={23} aria-hidden />
        </button>
        <button
          className="collapse-toggle"
          type="button"
          aria-label={collapsed ? tr("Expand menu") : tr("Collapse menu")}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <PanelLeft size={18} aria-hidden />
        </button>
        <dialog
          ref={drawer}
          className="drawer"
          aria-label={tr("Menu")}
          onClose={() => setOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="drawer-inner">
            <button
              className="drawer-close"
              type="button"
              aria-label={tr("Close menu")}
              onClick={() => setOpen(false)}
            >
              <X size={21} aria-hidden />
            </button>
            {links(() => setOpen(false))}
          </div>
        </dialog>
        <main className="content" data-page={section} key={role + section + (workId ?? "")}>
          {role!=="admin"&&<Reminders/>}
          {role === "teacher" &&
          [
            "overview",
            "crm",
            "schedule",
            "lessons",
            "students",
            "finance",
            "settings",
            "homework",
          ].includes(section) ? (
            <StudioPage section={section} />
          ) : section === "profile" ? (
            <Profile key={user.id} />
          ) : role === "admin" ? (
            <AdminPage section={section} />
          ) : (
            <LearningPage role={role} section={section} workId={workId} />
          )}
        </main>
        {role === "teacher" && (
          <>
            <nav className="bottom-nav" aria-label={tr("Quick actions")}>
              <Link
                href="/teacher"
                aria-current={section === "overview" ? "page" : undefined}
              >
                <LayoutGrid />
                {tr("Home")}
              </Link>
              <Link
                href="/teacher/schedule"
                aria-current={section === "schedule" ? "page" : undefined}
              >
                <CalendarDays />
                {tr("Schedule")}
              </Link>
              <button onClick={() => show(true)}>
                <Plus />
                {tr("Create")}
              </button>
              <Link
                href="/teacher/students"
                aria-current={section === "students" ? "page" : undefined}
              >
                <UsersRound />
                {tr("Students")}
              </Link>
              <button onClick={() => setOpen(true)}>
                <Menu />
                {tr("More")}
              </button>
            </nav>
            {palette && (
              <Palette
                close={() => show(false)}
                pages={navigation(tr).teacher.map(([slug, label]) => [
                  slug,
                  label,
                ])}
              />
            )}
          </>
        )}
      </div>
    </Session.Provider>
  );
}

function OtherSessions() {
  const tr = useText(),
    a = useAction();
  const [done, setDone] = useState(false);
  const [version, refresh] = useState(0);
  const { data, error } = useData<{
    sessions: {
      id: number;
      device: string;
      expires_at: string;
      current: boolean;
    }[];
    events: { event: string; device: string; created_at: string }[];
  }>("/security", version);
  const date = (v: string) =>
    new Date(v).toLocaleString(tr("en-GB"), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  const names: Record<string, string> = {
    login: tr("Signed in"),
    failed: tr("Unsuccessful sign-in"),
    register: tr("Account created"),
    logout: tr("Signed out"),
    reset: tr("Password reset"),
    verify: tr("Email verified"),
    setup: tr("Authenticator setup started"),
    enable: tr("Authenticator enabled"),
    disable: tr("Authenticator disabled"),
    renew: tr("Recovery codes replaced"),
    recovery: tr("Recovery code used"),
    others: tr("Other sessions closed"),
    revoke: tr("Session closed"),
    admin: tr("Account updated by administrator"),
  };
  return (
    <section className="card narrow stack">
      <div className="actions">
        <h2>{tr("Active sessions")}</h2>
        <button className="button" onClick={() => refresh((n) => n + 1)}>
          {tr("Reload log")}
        </button>
      </div>
      <ErrorLine message={error} />
      {data?.sessions.map((s) => (
        <div key={s.id} className="actions">
          <span>
            {s.device} · {tr("Until")} {date(s.expires_at)}
          </span>
          {s.current ? (
            <strong>{tr("This session")}</strong>
          ) : (
            <button
              className="button"
              disabled={a.busy}
              onClick={() =>
                void a.run(async () => {
                  await api("/sessions/" + s.id, "DELETE");
                  refresh((n) => n + 1);
                })
              }
            >
              {tr("Close session")}
            </button>
          )}
        </div>
      ))}
      <details>
        <summary>{tr("Security log")}</summary>
        {data?.events.map((e, i) => (
          <p key={i}>
            {names[e.event] ?? e.event}
            <br />
            <small>
              {date(e.created_at)} · {e.device}
            </small>
          </p>
        ))}
      </details>
      <button
        className="button"
        disabled={a.busy}
        onClick={() =>
          void a.run(async () => {
            await api("/sessions/others", "DELETE");
            refresh((n) => n + 1);
            setDone(true);
          })
        }
      >
        {tr("Sign out on other devices")}
      </button>
      {done && <p role="status">{tr("Other sessions closed")}</p>}
      <ErrorLine message={a.error} />
    </section>
  );
}
type ReminderData={minutes:number;events:{kind:"access"|"trial"|"lesson";starts:string}[]};
function Reminders({settings=false}:{settings?:boolean}){
 const tr=useText(),{user}=useSession(),a=useAction();
 const [tick,refresh]=useState(0);
 const path="/reminders";
 const {data,error}=useData<ReminderData>(path,tick);
 useEffect(()=>{
 const reload=()=>refresh(n=>n+1);
 window.addEventListener("reminders-change",reload);
 const timer=settings?undefined:window.setInterval(reload,60000);
 return ()=>{window.clearInterval(timer);window.removeEventListener("reminders-change",reload)};
 },[settings]);
 if(settings)return <details><summary>{tr("Reminders")}</summary>
 {data&&<label>{tr("Notify before class")}<Select name="reminder" value={String(data.minutes)} disabled={a.busy} onChange={e=>{
 const minutes=Number(e.target.value);
 void a.run(async()=>{await api(path,"PUT",{minutes});window.dispatchEvent(new Event("reminders-change"))})
 }}>{[0,10,15,30,60].map(m=><option key={m} value={m}>{m?m+" "+tr("min"):tr("Off")}</option>)}</Select></label>}
 <p>{tr("Reminders appear here while the app is open.")}</p>
 {user.role==="teacher"&&<p>{tr("Also controls connected Telegram and the three-day access reminder.")}</p>}
 <ErrorLine message={a.error||error}/></details>;
 if(!data?.events.length)return null;
 const titles={lesson:tr("Lesson starts soon"),trial:tr("Trial starts soon"),access:tr("Access ends soon")};
 return <div className="notice" role="status">{data.events.map((e,i)=><div key={i}>
 <Link href={user.role==="student"?"/student":e.kind==="access"?"/teacher/settings":e.kind==="trial"?"/teacher/crm":"/teacher/schedule"}>{titles[e.kind]} · {new Date(e.starts).toLocaleString(tr("en-GB"),{dateStyle:"short",timeStyle:"short"})}</Link></div>)}</div>
}

function Profile() {
  const tr = useText();
  const { user, update } = useSession();
  const action = useAction();
  const [success, setSuccess] = useState(false);
  return (
    <>
      <Heading title={tr("Account settings")} />
      <div className="account-grid">
      <section>
      <div className="account-title"><span className="avatar">{user.name.slice(0,1).toUpperCase()}</span><div><strong>{user.name}</strong><br/><small>{labels(tr)[user.role]}</small></div></div>
      <form
        className="card form narrow"
        onSubmit={(event) => {
          event.preventDefault();
          setSuccess(false);
          const { name, theme } = Object.fromEntries(
            new FormData(event.currentTarget),
          );
          void action.run(async () => {
            update(await api<User>("/me", "PUT", { name, theme }));
            setSuccess(true);
          });
        }}
      >
        <label>
          {tr("Name")}
          <input name="name" defaultValue={user.name} maxLength={80} required />
        </label>
        <label>
          {tr("Email")}
          <input value={user.email} readOnly />
        </label>
        {user.verified ? (
          <p className="good">{tr("Email verified")}</p>
        ) : (
          <Verify />
        )}
        <label>
          {tr("Appearance")}
          <Select name="theme" defaultValue={user.theme}>
            <option value="system">{tr("System")}</option>
            <option value="light">{tr("Light")}</option>
            <option value="dark">{tr("Dark")}</option>
          </Select>
        </label>
        <ErrorLine message={action.error} />
        {success && (
          <p className="notice" role="status">
            {tr("Settings saved")}
          </p>
        )}
        <button className="button primary" disabled={action.busy}>
          {tr("Save")}
        </button>
      </form>
      </section>
      <section className="account-options">
        <div className="row"><strong>{tr("Language")}</strong><LanguageSwitch /></div>
        {user.role!=="admin"&&<Reminders settings/>}
        <details id="factor"><summary>{tr("Two-factor authentication")}</summary><Factor /></details>
        <details id="sessions"><summary>{tr("Active sessions")}</summary><OtherSessions /></details>
        <details id="privacy"><summary>{tr("Data and permissions")}</summary><Privacy /></details>
        <Link href="/faq"><HelpCircle size={17}/> {tr("Help")}</Link>
      </section>
      </div>
    </>
  );
}

export function Hero({ student, href }: { student: boolean; href: string }) {
  const tr = useText();
  return (
    <section className="hero">
      <div>
        <div className="eyebrow">
          {student ? tr("Learning path") : tr("Group work")}
        </div>
        <h2>
          {student ? tr("Exam preparation") : tr("Build your next assignment")}
        </h2>
        <p>
          {student
            ? tr("Open assignments and track your grades.")
            : tr(
                "Select tasks, assign them to a student and review their submission.",
              )}
        </p>
        <Link href={href} className="button hero-button">
          {student ? tr("My assignments") : tr("Open builder")}
          <ChevronRight size={17} aria-hidden />
        </Link>
      </div>
      <div className="hero-art" aria-hidden>
        <span className="hero-index">EDUVIX / {student ? "02" : "01"}</span>
        <strong>{student ? "Δ" : "∑"}</strong>
        <span className="hero-coordinate">
          {student ? tr("PROGRESS") : tr("PAPERS")} ↗
        </span>
      </div>
    </section>
  );
}
