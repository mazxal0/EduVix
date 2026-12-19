"use client";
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
  const { data } =
    useData<Pick<Studio, "active" | "settings">>("/teacher/access");
  if (!data) return null;
  const s = data.settings;
  return (
    <Link className="trial" href="/teacher/settings" title="Подписка">
      <Clock3 size={17} />
      <span>
        {!data.active ? "Доступ истёк" : (s.plan ?? "Пробный период")}
        <small>
          до{" "}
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
          <button className="icon-btn" aria-label="Закрыть" onClick={close}>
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
  const { data } = useData<Studio>(endpoint);
  const [q, set] = useState("");
  const links = [
    ["students?new=pupil", "Добавить ученика"],
    ["schedule?new=lesson", "Создать занятие"],
    ["finance?new=payment", "Зарегистрировать оплату"],
    ["constructor", "Создать домашнее задание"],
    ...pages,
    ...(data?.pupils.map((p) => ["students?pupil=" + p.id, p.name]) ?? []),
  ].filter(([, label]) => label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal title="Быстрые действия" close={close} center>
      <div className="form">
        <label>
          <input
            autoFocus
            aria-label="Быстрый поиск"
            value={q}
            placeholder="Ученик, команда или раздел"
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
          {!links.length && "Ничего не найдено"}
        </nav>
      </div>
    </Modal>
  );
}
const titles: Record<string, string> = {
  pupil: "Добавить ученика",
  lesson: "Добавить занятие",
  payment: "Новая операция",
  finish: "Завершить занятие",
  onboard: "Настроим рабочее место",
  view: "Карточка ученика",
};
export function StudioPage({ section }: { section: string }) {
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
    ["overview", "homework", "students"].includes(section) ? "/works" : null,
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
    if (section !== "students" || (panel && panel.type !== "view")) return;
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
          Повторить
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
          ? "Занятие проведено"
          : body.action === "payment"
            ? "Операция записана"
            : "Сохранено",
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
          Нет подключения. Проверьте сеть перед сохранением.
        </p>
      )}
      {!data.active && (
        <p className="notice">
          Доступ истёк. Данные можно посмотреть и{" "}
          <Link href="/teacher/settings">выгрузить</Link>.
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
      {section === "students" && <People {...tools} />}
      {section === "homework" && (
        <>
          <Heading
            title="Домашние задания"
            action={
              <Link className="button primary" href="/teacher/constructor">
                <Plus size={18} />
                Создать работу
              </Link>
            }
          />
          {work.data ? (
            <section className="card">
              <WorkList role="teacher" rows={work.data} />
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
          <Heading title="Настройки" />
          <div className="dash-grid">
            <section className="card">
              <SettingsForm {...tools} />
            </section>
            <div className="stack">
              <section className="card stack">
                <h2>{s.plan || "Пробный период"}</h2>
                <p>
                  До{" "}
                  {local(s.paid_until || s.trial_end, s.zone).replace("T", " ")}{" "}
                  · {s.zone}
                </p>
                <Link href="/#plans">Посмотреть тарифы</Link>
                <p className="muted">
                  Продление вручную через администратора. Автосписаний нет.
                </p>
              </section>
              <section className="card stack">
                <h2>Профиль и данные</h2>
                <Link href="/teacher/profile">Имя и тема оформления</Link>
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
                  Выгрузить журнал JSON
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
              ? "Изменить ученика"
              : panel.type === "lesson" && panel.l
                ? "Занятие"
                : titles[panel.type]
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
