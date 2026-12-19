"use client";
import { useText } from "./language";
export type Tutor = {
  layout?: string;
  accent?: string;
  sections?: { heading: string; text: string }[];
  name: string;
  subject: string;
  bio: string;
  offer: string;
  telegram: string;
};

export function TutorCard({ profile: p }: { profile: Tutor }) {
  const tr = useText();
  const handle = p.telegram.trim().replace(/^@/, "");
  return (
    <article
      className="tutor-sheet"
      data-layout={p.layout}
      style={{ borderTopColor: p.accent }}
    >
      <div className="folio">{p.subject || tr("Your subject")}</div>
      <h1>{p.name || tr("Your public name")}</h1>
      <p>{p.bio || tr("Introduce yourself to prospective students.")}</p>
      {p.sections?.map((b, i) => (
        <section
          key={i}
          style={{
            borderInlineStart: "3px solid " + (p.accent || "var(--marker)"),
            paddingInlineStart: 16,
          }}
        >
          <h2>{b.heading}</h2>
          <p>{b.text}</p>
        </section>
      ))}
      {p.offer && <strong>{p.offer}</strong>}
      {/^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(handle) && (
        <a
          className="button primary"
          href={"https://t.me/" + handle}
          target="_blank"
          rel="noopener noreferrer"
        >
          {tr("Message on Telegram ↗")}
        </a>
      )}
    </article>
  );
}
