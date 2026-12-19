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
            <h1>Link unavailable</h1>
            <p>
              {invitation.status === 404
                ? "Ask your teacher for a new invitation."
                : invitation.error}
            </p>
            <Link className="button" href="/login">
              Sign in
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
        tag="EduVix / EGE"
        title={
          mode === "join"
            ? joined
              ? "Account linked"
              : invitation.data?.personal
                ? "Personal invitation"
                : "Teacher invitation"
            : (info?.title ?? "Shared assignment")
        }
        subtitle={
          info
            ? subjects[info.subject] +
              " · " +
              info.teacher +
              " · " +
              info.count +
              " tasks" +
              (info.minutes ? " · " + info.minutes + " min." : "")
            : mode === "join"
              ? invitation.data
                ? "Teacher · " + invitation.data.teacher
                : ""
              : "Open this assignment as a student."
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
            Register
          </Link>
          <Link className="button" href={"/login?next=" + next}>
            Already registered
          </Link>
        </div>
      )}
      {role && role !== "student" && (
        <div className="form">
          <p>
            This link is for students. Sign out to switch
            accounts.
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
            Switch account
          </button>
        </div>
      )}
      {role === "student" &&
        mode === "join" &&
        (joined ? (
          <div className="form">
            <p role="status">You are connected to your teacher.</p>
            <Link className="button primary" href="/student">
              Open dashboard
            </Link>
          </div>
        ) : joinError ? (
          <Link className="button" href="/student">
            Dashboard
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
          Open assignment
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
      <h2>General link</h2>
      <p className="muted">
        For new students. If a record exists, use its personal
        invitation link.
      </p>
      {link && (
        <label>
          Invitation link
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
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              className="button"
              disabled={action.busy}
              onClick={() => {
                if (
                  confirm("This will invalidate the old link. Continue?")
                )
                  invite(true);
              }}
            >
              Renew link
            </button>
          </>
        ) : (
          <button
            className="button primary"
            disabled={action.busy}
            onClick={() => invite(false)}
          >
            Show link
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
      !confirm("This will invalidate the previous link. Continue?")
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
    if (!confirm("Revoke invitation for " + p.name + "?")) return;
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
          Account linked
          {p.account_name && p.account_name !== p.name
            ? " · " + p.account_name
            : ""}
        </span>
        <Link href={"/teacher/analytics?student=" + p.account}>Analytics</Link>
      </div>
    );
  if (p.archived)
    return (
      <p className="muted">
        Restore this student before inviting them.
      </p>
    );
  return (
    <section className="personal">
      <h3>
        <Link2 size={18} />
        Personal link
      </h3>
      <p>
        {active
          ? "Valid until " +
            new Date(expires!).toLocaleString("en-GB", {
              timeZone: zone,
              day: "numeric",
              month: "long",
              hour: "2-digit",
              minute: "2-digit",
            }) +
            (link
              ? ". Share only with this student."
              : ". Replace this link to copy a new one.")
          : "Signing in or registering will link the student to this record. The link expires in 7 days."}
      </p>
      {active && link && (
        <div className="copy-link">
          <input
            aria-label="Personal student link"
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
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      {manual && active && <small>Copy the selected link manually.</small>}
      <div className="actions">
        <button
          className={active ? "text-action" : "button"}
          onClick={issue}
          disabled={action.busy}
        >
          {active ? (
            <>
              <RefreshCw size={15} />
              Replace link
            </>
          ) : (
            <>Create link</>
          )}
        </button>
        {active && (
          <button
            className="text-action danger"
            onClick={revoke}
            disabled={action.busy}
          >
            <Unlink size={15} />
            Revoke
          </button>
        )}
      </div>
      {revoked && <small role="status">Invitation revoked</small>}
      <ErrorLine message={action.error} />
    </section>
  );
}
