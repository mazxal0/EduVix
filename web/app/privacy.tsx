"use client";
import { useState } from "react";
import { useText } from "./language";
import { api } from "./model";
import { useSession, useData, useAction, ErrorLine } from "./ui";
import { download } from "./studio-model";
type Personal = {
  account: { terms: string | null; registered: string; mfa: boolean };
  publication?: {
    published: boolean;
    since: string;
    version: string;
    withdrawn?: string;
  };
  telegram: boolean;
};
export function Privacy() {
  const t = useText(),
    a = useAction(),
    { user } = useSession();
  const [version, refresh] = useState(0);
  const { data, error } = useData<Personal>("/privacy", version);
  if (!data) return <ErrorLine message={error} />;
  return (
    <section className="card narrow stack">
      <h2>{t("Data and permissions")}</h2>
      <p>
        {t("User agreement version")} · {data.account.terms || "—"} ·{" "}
        {new Date(data.account.registered).toLocaleDateString(t("en-GB"))}
      </p>
      {data.publication && (
        <div>
          {t("Public tutor page")} ·{" "}
          {data.publication.published ? t("Published") : t("Private")} ·{" "}
          {data.publication.version || "—"}
          {data.publication.published && (
            <button
              className="button"
              disabled={a.busy}
              onClick={() =>
                void a.run(async () => {
                  await api("/teacher/page", "DELETE");
                  refresh((x) => x + 1);
                })
              }
            >
              {t("Withdraw publication consent")}
            </button>
          )}
        </div>
      )}
      {data.telegram && (
        <button
          className="button"
          disabled={a.busy}
          onClick={() =>
            void a.run(async () => {
              await api("/teacher/telegram", "DELETE");
              refresh((x) => x + 1);
            })
          }
        >
          {t("Disconnect Telegram")}
        </button>
      )}
      <button
        className="button"
        onClick={() =>
          download(
            JSON.stringify(data, null, 2),
            "eduvix-account.json",
            "application/json",
          )
        }
      >
        {t("Export profile and submissions")}
      </button>
      {user.role !== "admin" && (
        <details>
          <summary>{t("Close account")}</summary>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!confirm(t("Permanently close this account?"))) return;
              const values = Object.fromEntries(new FormData(e.currentTarget));
              void a.run(async () => {
                await api("/account", "DELETE", { ...values, confirm: true });
                try {
                  for (const key of Object.keys(localStorage))
                    if (
                      key === "vektor-builder:" + user.id ||
                      key.startsWith("vektor-work:" + user.id + ":")
                    )
                      localStorage.removeItem(key);
                } catch {}
                location.replace("/login");
              });
            }}
          >
            <p>
              {t(
                "Access, profile, invitations and tutor bookings will be removed. Lesson records, files, submissions and financial history may remain. Export your data first.",
              )}
            </p>
            <label>
              {t("Confirm password")}
              <input
                type="password"
                autoComplete="current-password"
                name="password"
                required
              />
            </label>
            {data.account.mfa && (
              <label>
                {t("Authenticator or recovery code")}
                <input name="code" autoComplete="one-time-code" required />
              </label>
            )}
            <button className="button" disabled={a.busy}>
              {t("Close my account permanently")}
            </button>
          </form>
        </details>
      )}
      <ErrorLine message={a.error} />
    </section>
  );
}
