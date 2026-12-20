"use client";
import { useState } from "react";
import { useText } from "./language";
import { api } from "./model";
import { useAction, useData, ErrorLine } from "./ui";
export function Factor() {
  const t = useText(),
    a = useAction();
  const [version, refresh] = useState(0),
    [setup, pair] = useState<{ secret: string; qr: string }>(),
    [codes, show] = useState<string[]>([]);
  const { data, error } = useData<{
    active: boolean;
    available: boolean;
    remaining: number;
  }>("/mfa", version);
  if (!data) return <ErrorLine message={error} />;
  return (
    <section className="card narrow form">
      <h2>{t("Two-factor authentication")}</h2>
      {!data.available ? (
        <p>{t("Authenticator unavailable")}</p>
      ) : codes.length ? (
        <>
          <p>
            {t(
              "Save these single-use recovery codes offline. They will only appear once.",
            )}
          </p>
          <code style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {codes.join("\n")}
          </code>
          <button className="button" onClick={() => show([])}>
            {t("I saved the codes")}
          </button>
        </>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              fields = Object.fromEntries(new FormData(form));
            const action = data.active
              ? (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                  "value",
                ) || "renew"
              : setup
                ? "enable"
                : "setup";
            if (
              data.active &&
              !confirm(
                t(
                  "Other devices will be signed out and old recovery codes invalidated. Continue?",
                ),
              )
            )
              return;
            void a.run(async () => {
              const result = await api<{
                secret: string;
                qr: string;
                codes?: string[];
              }>("/mfa/" + action, "POST", fields);
              if (action === "setup") pair(result);
              else {
                form.reset();
                pair(undefined);
                show(result.codes ?? []);
                refresh((n) => n + 1);
              }
            });
          }}
        >
          <p>
            {data.active
              ? t("Remaining recovery codes") + " · " + data.remaining
              : t("Use an authenticator app with a 30-second code.")}
          </p>
          <label>
            {t("Current password")}
            <input
              type="password"
              autoComplete="current-password"
              required
              name="password"
            />
          </label>
          {setup && (
            <>
              <p>{t("Scan within 10 minutes or enter this key manually.")}</p>
              <img
                src={setup.qr}
                alt="TOTP QR"
                style={{ width: 240, maxWidth: "100%" }}
              />
              <code style={{ overflowWrap: "anywhere" }}>{setup.secret}</code>
            </>
          )}
          {(setup || data.active) && (
            <label>
              {data.active
                ? t("Authenticator or recovery code")
                : t("Six-digit code")}
              <input
                required
                autoComplete="one-time-code"
                name="code"
                maxLength={data.active ? 16 : 6}
              />
            </label>
          )}
          <div className="actions">
            {data.active ? (
              <>
                <button disabled={a.busy} className="button" value="renew">
                  {t("Replace recovery codes")}
                </button>
                <button disabled={a.busy} className="button" value="disable">
                  {t("Disable two-factor authentication")}
                </button>
              </>
            ) : (
              <button className="button primary" disabled={a.busy}>
                {setup ? t("Enable protection") : t("Set up authenticator")}
              </button>
            )}
            {setup && (
              <button
                className="button"
                type="button"
                onClick={() => pair(undefined)}
              >
                {t("Cancel")}
              </button>
            )}
          </div>
        </form>
      )}
      <ErrorLine message={a.error} />
    </section>
  );
}
