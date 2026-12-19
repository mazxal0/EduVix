"use client";

import { Select } from "./select";
import { AccountLink, Verify } from "./mail";
import { StudioPage, Palette, TrialLink } from "./studio";
import {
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

const navigation = {
  teacher: [
    ["overview", "Home", LayoutGrid],
    ["schedule", "Schedule", CalendarDays],
    ["students", "Students", UsersRound],
    ["lessons", "Lessons", Clock3],
    ["homework", "Homework", ClipboardList],
    ["constructor", "Builder", Workflow],
    ["tasks", "Task bank", BookOpen],
    ["finance", "Finances", Wallet],
    ["analytics", "Analytics", ChartNoAxesColumn],
    ["settings", "Settings", Settings],
  ],
  student: [
    ["overview", "My overview", LayoutGrid],
    ["assignments", "My assignments", ClipboardList],
    ["progress", "My progress", Activity],
  ],
  admin: [
    ["overview", "Activity", ChartNoAxesColumn],
    ["users", "Users", UsersRound],
  ],
} as const;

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
  }, [path, version]);
  return state.path === path && state.version === version ? state : {};
}

export function useAction() {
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
      setError(
        error instanceof Error ? error.message : "Action failed",
      );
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
  return (
    <p className="notice skeleton" role="status">
      Loading…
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
function Brand() {
  return (
    <Link href="/" className="brand" aria-label="EduVix — home">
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
  const [mode, change] = useState("");
  useEffect(() => {
    const type = location.hash.slice(1).split("=")[0];
    if (["reset", "verify"].includes(type)) change(type);
  }, []);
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
      const user = await api<User>(register ? "/register" : "/login", "POST", {
        ...fields,
        ...(next?.startsWith("/join/") && register
          ? { invite: next.split("/")[2] }
          : {}),
      });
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
            Time for
            <br />
            students<span>.</span>
          </h1>
          <p>Manage lessons, grading and payments together.</p>
        </div>
        <Link href="/faq" className="issue">
          Help ↗
        </Link>
      </div>
      <div className="login-body">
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
              <div className="eyebrow">Dashboard</div>
              <h2>{register ? "Create account" : "Sign in to EduVix"}</h2>
            </div>
            {register && (
              <>
                <label>
                  Name
                  <input name="name" required maxLength={80} />
                </label>
                <label>
                  Role
                  <Select
                    name="role"
                    defaultValue={next ? "student" : "teacher"}
                  >
                    <option value="student">Student</option>
                    {!next && <option value="teacher">Teacher</option>}
                  </Select>
                </label>
              </>
            )}
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={register ? 10 : undefined}
                required
              />
            </label>
            <ErrorLine message={action.error} />
            <button className="button primary" disabled={action.busy}>
              {register ? "Register" : "Sign in"}{" "}
              <ArrowRight size={18} aria-hidden />
            </button>
            <button
              className="button"
              type="button"
              onClick={() => {
                action.clear();
                setRegister(!register);
              }}
            >
              {register ? "Already registered" : "Create account"}
            </button>
            {!register && (
              <button
                type="button"
                className="bare"
                onClick={() => change("forgot")}
              >
                Forgot password?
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
          Back to sign in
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
          title="Search"
        >
          <Search size={18} />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
      )}

      <nav aria-label="Main navigation">
        {navigation[role].map(([slug, label, Icon]) => (
          <Link
            key={slug}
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
        {role === "teacher" && (
          <>
            <Link href="/faq" title="Help">
              <HelpCircle size={18} />
              <span>Help</span>
            </Link>
            <TrialLink />
          </>
        )}
        <Link
          className="identity"
          href={"/" + role + "/profile"}
          aria-label={"Profile: " + user.name + ", " + labels[role]}
          aria-current={section === "profile" ? "page" : undefined}
          onClick={onNavigate}
        >
          <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <span>
            <b>{user.name}</b>
            <small>{labels[role]}</small>
          </span>
        </Link>
        <button
          type="button"
          className="side-link"
          title="Sign out"
          disabled={logout.busy}
          onClick={() =>
            void logout.run(async () => {
              await api("/logout", "POST");
              router.replace("/login");
            })
          }
        >
          <LogOut size={19} aria-hidden />
          <span>Sign out</span>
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
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Menu size={23} aria-hidden />
        </button>
        <button
          className="collapse-toggle"
          type="button"
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <PanelLeft size={18} aria-hidden />
        </button>
        <dialog
          ref={drawer}
          className="drawer"
          aria-label="Menu"
          onClose={() => setOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="drawer-inner">
            <button
              className="drawer-close"
              type="button"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            >
              <X size={21} aria-hidden />
            </button>
            {links(() => setOpen(false))}
          </div>
        </dialog>
        <main className="content" key={role + section + (workId ?? "")}>
          {role === "teacher" &&
          [
            "overview",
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
            <nav className="bottom-nav" aria-label="Quick actions">
              <Link
                href="/teacher"
                aria-current={section === "overview" ? "page" : undefined}
              >
                <LayoutGrid />
                Home
              </Link>
              <Link
                href="/teacher/schedule"
                aria-current={section === "schedule" ? "page" : undefined}
              >
                <CalendarDays />
                Schedule
              </Link>
              <button onClick={() => show(true)}>
                <Plus />
                Create
              </button>
              <Link
                href="/teacher/students"
                aria-current={section === "students" ? "page" : undefined}
              >
                <UsersRound />
                Students
              </Link>
              <button onClick={() => setOpen(true)}>
                <Menu />
                More
              </button>
            </nav>
            {palette && (
              <Palette
                close={() => show(false)}
                pages={navigation.teacher.map(([slug, label]) => [slug, label])}
              />
            )}
          </>
        )}
      </div>
    </Session.Provider>
  );
}

function Profile() {
  const { user, update } = useSession();
  const action = useAction();
  const [success, setSuccess] = useState(false);
  return (
    <>
      <Heading tag="Settings" title="Dashboard" />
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
          Name
          <input name="name" defaultValue={user.name} maxLength={80} required />
        </label>
        <label>
          Email
          <input value={user.email} readOnly />
        </label>
        {user.verified ? (
          <p className="good">Email verified</p>
        ) : (
          <Verify />
        )}
        <label>
          Topic
          <Select name="theme" defaultValue={user.theme}>
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Select>
        </label>
        <ErrorLine message={action.error} />
        {success && (
          <p className="notice" role="status">
            Settings saved
          </p>
        )}
        <button className="button primary" disabled={action.busy}>
          Save
        </button>
      </form>
    </>
  );
}

export function Hero({ student, href }: { student: boolean; href: string }) {
  return (
    <section className="hero">
      <div>
        <div className="eyebrow">
          {student ? "Learning path" : "Group work"}
        </div>
        <h2>{student ? "Exam preparation" : "Build your next assignment"}</h2>
        <p>
          {student
            ? "Open assignments and track your grades."
            : "Select tasks, assign them to a student and review their submission."}
        </p>
        <Link href={href} className="button hero-button">
          {student ? "My assignments" : "Open builder"}
          <ChevronRight size={17} aria-hidden />
        </Link>
      </div>
      <div className="hero-art" aria-hidden>
        <span className="hero-index">EDUVIX / {student ? "02" : "01"}</span>
        <strong>{student ? "Δ" : "∑"}</strong>
        <span className="hero-coordinate">
          {student ? "PROGRESS" : "PAPERS"} ↗
        </span>
      </div>
    </section>
  );
}
