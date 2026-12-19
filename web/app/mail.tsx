"use client";
import {useText} from "./language";
import { useState } from "react";
import { api } from "./model";
import { useAction, ErrorLine } from "./ui";
export function AccountLink({
  mode,
  back,
}: {
  mode: string;
  back: () => void;
}) {
 const tr=useText();
  const action = useAction();
  const [done, set] = useState(false);
  const forgot = mode === "forgot",
    reset = mode === "reset";
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        void action.run(async () => {
          await api(forgot ? "/forgot" : "/redeem", "POST", {
            ...fields,
            kind: mode,
            token: location.hash.split("=")[1],
          });
          set(true);
        });
      }}
    >
      <h2>
        {forgot
          ? tr("Reset password")
          : reset
            ? tr("New password")
            : tr("Verify email")}
      </h2>
      {done ? (
        <p role="status">
          {forgot
            ? tr("Check your inbox if you have an account. The link expires in 30 minutes.")
            : reset
              ? tr("Password updated. Sign in again.")
              : tr("Email verified.")}
        </p>
      ) : (
        <>
          {forgot && (
            <label>
              {tr("Your email")}
              <input type="email" name="email" required />
            </label>
          )}
          {reset && (
            <label>
              {tr("New password")}
              <input
                type="password"
                name="password"
                required
                minLength={10}
                autoComplete="new-password"
              />
            </label>
          )}
          <ErrorLine message={action.error} />
          <button className="button primary" disabled={action.busy}>
            {forgot
              ? tr("Request link")
              : reset
                ? tr("Update password")
                : tr("Verify address")}
          </button>
        </>
      )}
      <button
        type="button"
        className="button"
        onClick={() => {
          history.replaceState(null, "", location.pathname + location.search);
          back();
        }}
      >
        {tr("Back to sign in")}
      </button>
    </form>
  );
}
export function Verify() {
 const tr=useText();
  const action = useAction();
  const [sent, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className="button"
        disabled={sent || action.busy}
        onClick={() =>
          void action.run(async () => {
            await api("/verify-email", "POST");
            set(true);
          })
        }
      >
        {tr("Verify email")}
      </button>
      {sent && <p role="status">{tr("Request received. Check your email.")}</p>}
      <ErrorLine message={action.error} />
    </>
  );
}
