import { Preview } from "./preview";
import plans from "../plans.json";
import Link from "next/link";
import { PublicAccount } from "./public-account";

export const faq = [
  [
    "How do I get started as a teacher?",
    "Set your rate, add a student and schedule a lesson. Send an invitation so the student can submit work online. Assign tasks directly or share a set.",
  ],
  [
    "Which subjects are available?",
    "Schedule any subject. The EGE bank supports math and computer science. Choose the task number, question, answer type, score and criteria.",
  ],
  [
    "Can students retry?",
    "Teachers set the attempt limit. Each submission is saved separately and timed attempts have independent timers.",
  ],
  [
    "When can students see correct answers?",
    "Teachers can reveal solutions after each submission, after the last attempt or keep them hidden. Students can revisit their own answers.",
  ],
  [
    "How are extended answers graded?",
    "Short answers are checked automatically. Teachers grade extended answers using their criteria. Scores stay provisional until reviewed.",
  ],
  [
    "Can I add formulas and photos?",
    "Yes. The editor supports LaTeX with live preview and inline images. Assigned participants can access the images.",
  ],
  [
    "How does task generation work?",
    "Using your topic and format DeepSeek drafts a question, answer and solution for teacher review. Availability depends on server settings.",
  ],
  [
    "What can I track?",
    "Review individual attempts and answers. Charts show daily submissions and average graded scores for the selected filters.",
  ],
];

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-site">
      <header className="public-header">
        <Link href="/" className="public-logo" aria-label="EduVix — home">
          <img width="36" height="36" src="/icon.svg" alt="" />
          <strong>EduVix</strong>
        </Link>
        <nav aria-label="About EduVix">
          <Link href="/features">Features</Link>
          <Link href="/#plans">Pricing</Link>
          <Link href="/about">About</Link>
          <Link href="/faq">FAQ</Link>
        </nav>
        <div className="actions">
          <PublicAccount />
          <Link className="button primary" href="/login?register=1">
            Try for free
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="public-footer">
        <Link href="/">EduVix</Link>
        <p>A workspace for teachers and students.</p>
        <nav aria-label="Information">
          <Link href="/features">Features</Link>
          <Link href="/about">About</Link>
          <Link href="/faq">FAQ</Link>
        </nav>
      </footer>
    </div>
  );
}
export function Landing() {
  return (
    <PublicShell>
      <section className="pitch">
        <div className="pitch-copy">
          <span className="folio">The independent tutor’s planner</span>
          <h1>
            Lessons in order.<br/><em>Time to teach.</em>
          </h1>
          <p>
            Plan your week, see who’s paid and send practice papers your students can solve on their phones.
          </p>
          <div className="actions">
            <Link className="button primary" href="/login?register=1">
              Try for free
            </Link>
            <Link className="button" href="#demo">
              Explore the planner ↓
            </Link>
          </div>
          <small>14 days free · No card required</small>
        </div>
        <div className="planner"><img src="/book-cat.svg" width="390" height="150" alt="" /><Preview /></div>
      </section>
      <section className="public-section process">
        <h2>From lesson to payment</h2>
        <div className="features-grid">
          {[
            [
              "Schedule",
              "Plan recurring lessons. Move one lesson or reschedule the remaining series.",
            ],
            [
              "Student records",
              "Keep goals, plans and private notes together. Share assignments by link.",
            ],
            [
              "Payment tracking",
              "Record partial payments and refunds. Check balances before each lesson.",
            ],
          ].map(([h, p]) => (
            <article key={h}>
              <h3>{h}</h3>
              <p>{p}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="public-section" id="plans">
        <h2>Pricing</h2>
        <div className="features-grid">
          {plans.map((p) => (
            <article className="card" key={p.name}>
              <h3>{p.name}</h3>
              <strong>{p.month} ₽ / month</strong>
              <p>{p.year} ₽ per year</p>
            </article>
          ))}
        </div>
        <p>
          All plans include the same features during testing. Renewals are
          manual, with no automatic charges.
        </p>
      </section>
      <section className="public-section">
        <h2>Common questions</h2>
        <FAQList items={faq.slice(0, 3)} />
        <Link href="/faq">View all FAQs →</Link>
      </section>
      <section className="public-section">
        <h2>Schedule your first lesson</h2>
        <Link href="/login?register=1" className="button primary">
          Try for free
        </Link>
      </section>
    </PublicShell>
  );
}
export function FAQList({ items = faq }: { items?: string[][] }) {
  return (
    <div className="faq-list">
      {items.map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
