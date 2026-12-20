"use client";
import { useState } from "react";
import { api, APIError } from "../model";
import { useText } from "../language";
import { useAction, ErrorLine } from "../ui";
export function Withdraw() {
  const t = useText(),
    a = useAction();
  const [done, set] = useState(false);
  if (done)
    return (
      <p role="status">{t("Booking cancelled and contact details removed.")}</p>
    );
  return (
    <article className="tutor-sheet">
      <h1>{t("Manage booking")}</h1>
      <p>
        {t(
          "Cancelling releases the time slot and removes your name and email from the booking.",
        )}
      </p>
      <button
        className="button primary"
        disabled={a.busy}
        onClick={() =>
          void a.run(async () => {
            if (!confirm(t("Cancel this trial lesson?"))) return;
            try {
              await api("/trial-withdrawal", "POST", {
                token: location.hash.slice(1),
              });
            } catch (e) {
              if (e instanceof APIError && e.status === 404)
                throw Error(
                  t(
                    "This link has expired or the booking was already cancelled.",
                  ),
                );
              throw e;
            }
            history.replaceState(null, "", location.pathname);
            set(true);
          })
        }
      >
        {t("Cancel and withdraw consent")}
      </button>
      <ErrorLine message={a.error} />
    </article>
  );
}
