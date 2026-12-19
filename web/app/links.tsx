"use client";
import {
  Link2,
  Copy,
  Check,
  UserRoundCheck,
  RefreshCw,
  Unlink,
} from "lucide-react";
import type { Pupil } from "./studio-model";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, subjects } from "./model";
import type { Subject, User } from "./model";
import { ErrorLine, Heading, Loading, useAction, useData } from "./ui";

type Summary = {
  title: string;
  teacher: string;
  kind: "set" | "exam";
  minutes: number;
  subject: Subject;
  count: number;
};
export function LinkLanding({
  mode,
  token,
}: {
  mode: "join" | "share";
  token: string;
}) {
  const router = useRouter();
  const session = useData<User>("/me");
  const details = useData<Summary>(mode === "share" ? "/share/" + token : null);
  const invitation = useData<{ teacher: string; personal: boolean }>(
    mode === "join" && session.status === 401 ? "/join/" + token : null,
  );
  const [joined, setJoined] = useState(false);
  const [joinError, setJoinError] = useState("");
  const action = useAction();
  const role = session.data?.role;
  useEffect(() => {
    if (mode !== "join" || role !== "student") return;
    let active = true;
    api("/join/" + token, "POST")
      .then(() => {
        if (active) setJoined(true);
      })
      .catch((err) => {
        if (active) setJoinError(err.message);
      });
    return () => {
      active = false;
    };
  }, [mode, role, token]);
  const next = encodeURIComponent("/" + mode + "/" + token);
  const info = details.data;
  if (mode === "join" && session.status === 401 && !invitation.data)
    return (
      <main className="gate join-screen">
        {invitation.error ? (
          <>
            <h1>Ссылка недоступна</h1>
            <p>
              {invitation.status === 404
                ? "Попросите преподавателя прислать новое приглашение."
                : invitation.error}
            </p>
            <Link className="button" href="/login">
              Войти в кабинет
            </Link>
          </>
        ) : (
          <Loading />
        )}
      </main>
    );
  return (
    <main className="gate link-landing join-screen">
      <Link className="public-logo" href="/">
        <img src="/icon.svg" width={32} height={32} alt="" />
        EduVix
      </Link>
      <Heading
        tag="EduVix / ЕГЭ"
        title={
          mode === "join"
            ? joined
              ? "Кабинет подключён"
              : invitation.data?.personal
                ? "Личное приглашение"
                : "Приглашение к преподавателю"
            : (info?.title ?? "Работа по ссылке")
        }
        subtitle={
          info
            ? subjects[info.subject] +
              " · " +
              info.teacher +
              " · " +
              info.count +
              " заданий" +
              (info.minutes ? " · " + info.minutes + " мин." : "")
            : mode === "join"
              ? invitation.data
                ? "Преподаватель · " + invitation.data.teacher
                : ""
              : "Откройте работу в кабинете ученика."
        }
      />
      <ErrorLine
        message={
          details.error ||
          joinError ||
          action.error ||
          (session.status !== 401 ? session.error : undefined)
        }
      />
      {session.status === 401 && (
        <div className="actions">
          <Link
            className="button primary"
            href={"/login?next=" + next + "&register=1"}
          >
            Зарегистрироваться
          </Link>
          <Link className="button" href={"/login?next=" + next}>
            Уже есть аккаунт
          </Link>
        </div>
      )}
      {role && role !== "student" && (
        <div className="form">
          <p>
            Ссылка предназначена для ученика. Выйдите, чтобы войти в другой
            аккаунт.
          </p>
          <button
            className="button"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api("/logout", "POST");
                router.replace("/login?next=" + next);
              })
            }
          >
            Сменить аккаунт
          </button>
        </div>
      )}
      {role === "student" &&
        mode === "join" &&
        (joined ? (
          <div className="form">
            <p role="status">Вы прикреплены к преподавателю.</p>
            <Link className="button primary" href="/student">
              Открыть кабинет
            </Link>
          </div>
        ) : joinError ? (
          <Link className="button" href="/student">
            В кабинет
          </Link>
        ) : (
          <Loading />
        ))}
      {role === "student" && mode === "share" && info && (
        <button
          className="button primary"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              const { id } = await api<{ id: number }>(
                "/share/" + token + "/claim",
                "POST",
              );
              router.push("/student/assignments/" + id);
            })
          }
        >
          Открыть работу
        </button>
      )}
      {!session.data && !session.error && <Loading />}
    </main>
  );
}
export function InvitePanel() {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const action = useAction();
  const invite = (rotate: boolean) =>
    void action.run(async () => {
      const { token } = await api<{ token: string }>(
        "/teacher/invite" + (rotate ? "?rotate=1" : ""),
        "POST",
      );
      setLink(location.origin + "/join/" + token);
      setCopied(false);
    });
  return (
    <section className="form invite">
      <h2>Общая ссылка</h2>
      <p className="muted">
        Для новых учеников. Если карточка уже есть, отправьте персональную
        ссылку из неё.
      </p>
      {link && (
        <label>
          Ссылка для приглашения
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      <div className="actions">
        {link ? (
          <>
            <button
              className="button primary"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                })
              }
            >
              {copied ? "Скопировано" : "Скопировать"}
            </button>
            <button
              className="button"
              disabled={action.busy}
              onClick={() => {
                if (
                  confirm("Старая ссылка перестанет работать. Выпустить новую?")
                )
                  invite(true);
              }}
            >
              Обновить ссылку
            </button>
          </>
        ) : (
          <button
            className="button primary"
            disabled={action.busy}
            onClick={() => invite(false)}
          >
            Показать ссылку
          </button>
        )}
      </div>
      <ErrorLine message={action.error} />
    </section>
  );
}

export function PersonalInvite({
  p,
  reload,
  zone,
}: {
  p: Pupil;
  reload: () => void;
  zone: string;
}) {
  const action = useAction();
  const [link, setLink] = useState("");
  const [expires, until] = useState(p.invite_until);
  useEffect(() => {
    until(p.invite_until);
    setLink((previous) =>
      p.invite_until && Date.parse(p.invite_until) === Date.parse(expires ?? "")
        ? previous
        : "",
    );
  }, [p.invite_until]);
  const [copied, mark] = useState(false);
  const [revoked, revoking] = useState(false);
  const [manual, manualCopy] = useState(false);
  const active = !!expires && Date.parse(expires) > Date.now();
  const url = "/teacher/pupils/" + p.id + "/invite";
  function issue() {
    if (
      active &&
      !confirm("Предыдущая ссылка перестанет работать. Выпустить новую?")
    )
      return;
    void action.run(async () => {
      const result = await api<{ token: string; expires: string }>(url, "POST");
      setLink(location.origin + "/join/" + result.token);
      until(result.expires);
      mark(false);
      manualCopy(false);
      revoking(false);
      reload();
    });
  }
  function revoke() {
    if (!confirm("Отозвать приглашение для " + p.name + "?")) return;
    void action.run(async () => {
      await api(url, "DELETE");
      until(null);
      setLink("");
      revoking(true);
      reload();
    });
  }
  if (p.account)
    return (
      <div className="bound">
        <UserRoundCheck size={18} />
        <span>
          Кабинет подключён
          {p.account_name && p.account_name !== p.name
            ? " · " + p.account_name
            : ""}
        </span>
        <Link href={"/teacher/analytics?student=" + p.account}>Аналитика</Link>
      </div>
    );
  if (p.archived)
    return (
      <p className="muted">
        Чтобы пригласить ученика, верните карточку из архива.
      </p>
    );
  return (
    <section className="personal">
      <h3>
        <Link2 size={18} />
        Личная ссылка
      </h3>
      <p>
        {active
          ? "Действует до " +
            new Date(expires!).toLocaleString("ru-RU", {
              timeZone: zone,
              day: "numeric",
              month: "long",
              hour: "2-digit",
              minute: "2-digit",
            }) +
            (link
              ? ". Отправьте только этому ученику."
              : ". Чтобы скопировать ссылку заново, замените её.")
          : "После входа или регистрации ученик подключится к этой карточке. Ссылка действует 7 дней."}
      </p>
      {active && link && (
        <div className="copy-link">
          <input
            aria-label="Личная ссылка ученика"
            readOnly
            value={link}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="button primary"
            onClick={async (e) => {
              const field = e.currentTarget
                .previousElementSibling as HTMLInputElement;
              try {
                await navigator.clipboard.writeText(link);
                mark(true);
              } catch {
                field.focus();
                field.select();
                manualCopy(true);
              }
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "Скопировано" : "Копировать"}
          </button>
        </div>
      )}
      {manual && active && <small>Скопируйте выделенную ссылку вручную.</small>}
      <div className="actions">
        <button
          className={active ? "text-action" : "button"}
          onClick={issue}
          disabled={action.busy}
        >
          {active ? (
            <>
              <RefreshCw size={15} />
              Заменить ссылку
            </>
          ) : (
            <>Создать ссылку</>
          )}
        </button>
        {active && (
          <button
            className="text-action danger"
            onClick={revoke}
            disabled={action.busy}
          >
            <Unlink size={15} />
            Отозвать
          </button>
        )}
      </div>
      {revoked && <small role="status">Приглашение отозвано</small>}
      <ErrorLine message={action.error} />
    </section>
  );
}
