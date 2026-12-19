export type Tutor = {
  name: string;
  subject: string;
  bio: string;
  offer: string;
  telegram: string;
};

export function TutorCard({ profile: p }: { profile: Tutor }) {
  const handle = p.telegram.trim().replace(/^@/, "");
  return (
    <article className="tutor-sheet">
      <div className="folio">{p.subject || "Your subject"}</div>
      <h1>{p.name || "Your public name"}</h1>
      <p>{p.bio || "Introduce yourself to prospective students."}</p>
      {p.offer && <strong>{p.offer}</strong>}
      {/^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(handle) && (
        <a
          className="button primary"
          href={"https://t.me/" + handle}
          target="_blank"
          rel="noopener noreferrer"
        >
          Message on Telegram ↗
        </a>
      )}
    </article>
  );
}
