"use client";
import {noun} from "./messages";
import {useText,LanguageSwitch} from "./language";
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
 const tr=useText();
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
      <main className="gate join-screen"><LanguageSwitch/>
        {invitation.error ? (
          <>
            <h1>{tr("Link unavailable")}</h1>
            <p>
              {invitation.status === 404
                ? tr("Ask your teacher for a new invitation.")
                : invitation.error}
            </p>
            <Link className="button" href="/login">
              {tr("Sign in")}
            </Link>
          </>
        ) : (
          <Loading />
        )}
      </main>
    );
  return (
    <main className="gate link-landing join-screen"><LanguageSwitch/>
      <Link className="public-logo" href="/">
        <img src="/icon.svg" width={32} height={32} alt="" />
        EduVix
      </Link>
      <Heading
        tag={tr("EduVix / EGE")}
        title={
          mode === "join"
            ? joined
              ? tr("Account linked")
              : invitation.data?.personal
                ? tr("Personal invitation")
                : tr("Teacher invitation")
            : (info?.title ?? tr("Shared assignment"))
        }
        subtitle={
          info
            ? subjects(tr)[info.subject] +
              " · " +
              info.teacher +
              " · " +
              info.count +
              (" " + noun(tr,"task",info.count)) +
              (info.minutes ? " · " + info.minutes + (" " + tr("min.")) : "")
            : mode === "join"
              ? invitation.data
                ? (tr("Teacher ·") + " ") + invitation.data.teacher
                : ""
              : tr("Open this assignment as a student.")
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
            {tr("Register")}
          </Link>
          <Link className="button" href={"/login?next=" + next}>
            {tr("Already registered")}
          </Link>
        </div>
      )}
      {role && role !== "student" && (
        <div className="form">
          <p>
            {tr("This link is for students. Sign out to switch accounts.")}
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
            {tr("Switch account")}
          </button>
        </div>
      )}
      {role === "student" &&
        mode === "join" &&
        (joined ? (
          <div className="form">
            <p role="status">{tr("You are connected to your teacher.")}</p>
            <Link className="button primary" href="/student">
              {tr("Open dashboard")}
            </Link>
          </div>
        ) : joinError ? (
          <Link className="button" href="/student">
            {tr("Dashboard")}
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
          {tr("Open assignment")}
        </button>
      )}
      {!session.data && !session.error && <Loading />}
    </main>
  );
}
export function InvitePanel() {
 const tr=useText();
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
      <h2>{tr("General link")}</h2>
      <p className="muted">
        {tr("For new students. If a record exists, use its personal invitation link.")}
      </p>
      {link && (
        <label>
          {tr("Invitation link")}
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
              {copied ? tr("Copied") : tr("Copy")}
            </button>
            <button
              className="button"
              disabled={action.busy}
              onClick={() => {
                if (
                  confirm(tr("This will invalidate the old link. Continue?"))
                )
                  invite(true);
              }}
            >
              {tr("Renew link")}
            </button>
          </>
        ) : (
          <button
            className="button primary"
            disabled={action.busy}
            onClick={() => invite(false)}
          >
            {tr("Show link")}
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
 const tr=useText();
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
      !confirm(tr("This will invalidate the previous link. Continue?"))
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
    if (!confirm((tr("Revoke invitation for") + " ") + p.name + "?")) return;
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
          {tr("Account linked")}
          {p.account_name && p.account_name !== p.name
            ? " · " + p.account_name
            : ""}
        </span>
        <Link href={"/teacher/analytics?student=" + p.account}>{tr("Analytics")}</Link>
      </div>
    );
  if (p.archived)
    return (
      <p className="muted">
        {tr("Restore this student before inviting them.")}
      </p>
    );
  return (
    <section className="personal">
      <h3>
        <Link2 size={18} />
        {tr("Personal link")}
      </h3>
      <p>
        {active
          ? (tr("Valid until") + " ") +
            new Date(expires!).toLocaleString(tr("en-GB"), {
              timeZone: zone,
              day: "numeric",
              month: "long",
              hour: "2-digit",
              minute: "2-digit",
            }) +
            (link
              ? tr(". Share only with this student.")
              : tr(". Replace this link to copy a new one."))
          : tr("Signing in or registering will link the student to this record. The link expires in 7 days.")}
      </p>
      {active && link && (
        <div className="copy-link">
          <input
            aria-label={tr("Personal student link")}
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
            {copied ? tr("Copied") : tr("Copy")}
          </button>
        </div>
      )}
      {manual && active && <small>{tr("Copy the selected link manually.")}</small>}
      <div className="actions">
        <button
          className={active ? "text-action" : "button"}
          onClick={issue}
          disabled={action.busy}
        >
          {active ? (
            <>
              <RefreshCw size={15} />
              {tr("Replace link")}
            </>
          ) : (
            <>{tr("Create link")}</>
          )}
        </button>
        {active && (
          <button
            className="text-action danger"
            onClick={revoke}
            disabled={action.busy}
          >
            <Unlink size={15} />
            {tr("Revoke")}
          </button>
        )}
      </div>
      {revoked && <small role="status">{tr("Invitation revoked")}</small>}
      <ErrorLine message={action.error} />
    </section>
  );
}
