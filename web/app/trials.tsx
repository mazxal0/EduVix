"use client";
import { LegalCheck } from "./legal/check";
import { useState, useEffect } from "react";
import { api } from "./model";
import { useText } from "./language";
import { useData, useAction, ErrorLine } from "./ui";

const source = () =>
  new URLSearchParams(location.search)
    .get("utm_source")
    ?.trim()
    .toLowerCase() || "";
type Slot = {
  id: number;
  starts: string;
  duration: number;
  name?: string;
  email?: string;
};
export function Trials({ slug }: { slug?: string }) {
  const t = useText(),
    action = useAction();
  const [version, refresh] = useState(0),
    [chosen, pick] = useState<Slot>(),
    [done, finish] = useState<Slot>();
  const [link, setLink] = useState(""),
    [copied, mark] = useState(false);
  useEffect(() => {
    if (slug)
      void api("/tutors/" + slug + "/view", "POST", { source: source() }).catch(
        () => {},
      );
  }, [slug]);
  const path = slug ? "/tutors/" + slug + "/trials" : "/teacher/trials";
  const { data, error } = useData<Slot[]>(path, version);
  const format = new Intl.DateTimeFormat(t("en-GB"), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const label = (s: Slot) =>
    format.format(new Date(s.starts)) + " · " + s.duration + " " + t("min.");
  if (done)
    return (
      <div className="card stack">
        <p role="status">
          {t("Trial booked")} · {label(done)} ·{" "}
          {format.resolvedOptions().timeZone}
        </p>
        <small>
          {t("Save this private link to cancel before the lesson.")}
        </small>
        <div className="actions">
          <a href={link}>{t("Manage booking")}</a>
          <button
            className="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                mark(true);
              } catch {
                window.prompt(t("Manage booking"), link);
              }
            }}
          >
            {copied ? t("Link copied") : t("Copy cancellation link")}
          </button>
        </div>
      </div>
    );
  if (slug && !data?.length && !error && !action.error) return null;
  return (
    <section className="form" style={{ marginBlock: 24 }}>
      <h2>{slug ? t("Book a trial lesson") : t("Trial lessons")}</h2>
      <small>{format.resolvedOptions().timeZone}</small>
      {!slug && (
        <form
          className="actions"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void action.run(async () => {
              await api(path, "POST", {
                starts: new Date(String(f.get("date"))).toISOString(),
                duration: Number(f.get("duration")),
              });
              refresh((v) => v + 1);
            });
          }}
        >
          <label>
            {t("Start time")}
            <input type="datetime-local" required name="date" />
          </label>
          <label>
            {t("Minutes")}
            <input
              type="number"
              min={10}
              max={180}
              required
              defaultValue={30}
              name="duration"
            />
          </label>
          <button className="button primary" disabled={action.busy}>
            {t("Offer slot")}
          </button>
        </form>
      )}
      <div className="actions">
        {data?.map((s) =>
          slug ? (
            <button
              className={"button" + (chosen?.id === s.id ? " primary" : "")}
              key={s.id}
              aria-pressed={chosen?.id === s.id}
              onClick={() => pick(s)}
            >
              {label(s)}
            </button>
          ) : (
            <div key={s.id} style={{ width: "100%", overflowWrap: "anywhere" }}>
              {label(s)} ·{" "}
              {s.name ? (
                <a href={"mailto:" + s.email}>
                  {s.name} · {s.email}
                </a>
              ) : (
                t("Available")
              )}
              <button
                className="button"
                disabled={action.busy}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Remove this slot? Notify any booked student yourself.",
                      ),
                    )
                  )
                    void action.run(async () => {
                      try {
                        await api(
                          path + "/" + s.id + "?booked=" + !!s.email,
                          "DELETE",
                        );
                      } finally {
                        refresh((v) => v + 1);
                      }
                    });
                }}
              >
                {t("Remove slot")}
              </button>
            </div>
          ),
        )}
      </div>
      {slug && chosen && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void action.run(async () => {
              try {
                const result = await api<{ token: string }>(
                  path + "/" + chosen.id,
                  "POST",
                  {
                    ...Object.fromEntries(f),
                    source: source(),
                  },
                );
                const origin = location.hostname.endsWith(".eduvix.ru")
                  ? "https://eduvix.ru"
                  : location.origin;
                setLink(origin + "/booking#" + result.token);
                finish(chosen);
              } finally {
                pick(undefined);
                refresh((v) => v + 1);
              }
            });
          }}
        >
          <label>
            {t("Your name")}
            <input required name="name" maxLength={80} />
          </label>
          <label>
            Email
            <input type="email" required name="email" maxLength={254} />
          </label>
          <label>{t("Promo code")}<input name="promo" maxLength={24} defaultValue={new URLSearchParams(location.search).get("ref")??""}/></label>
          <LegalCheck kind="consent" />
          <small>
            {t("Your name and email will be shared with this tutor.")}
          </small>
          <button className="button primary" disabled={action.busy}>
            {t("Confirm booking")}
          </button>
        </form>
      )}
      <ErrorLine message={error || action.error} />
    </section>
  );
}
