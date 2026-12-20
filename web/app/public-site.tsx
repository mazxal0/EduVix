import {LanguageSwitch} from "./language";
import type {Translator} from "./messages";
import {serverText} from "./server-language";
import { Preview } from "./preview";
import plans from "../plans.json";
import Link from "next/link";
import { PublicAccount } from "./public-account";

export const faq = (tr: Translator) => [
  [
    tr("How do I get started as a teacher?"),
    tr("Set your rate, add a student and schedule a lesson. Send an invitation so the student can submit work online. Assign tasks directly or share a set."),
  ],
  [
    tr("Which subjects are available?"),
    tr("Schedule any subject. The EGE bank supports math and computer science. Choose the task number, question, answer type, score and criteria."),
  ],
  [
    tr("Can students retry?"),
    tr("Teachers set the attempt limit. Each submission is saved separately and timed attempts have independent timers."),
  ],
  [
    tr("When can students see correct answers?"),
    tr("Teachers can reveal solutions after each submission, after the last attempt or keep them hidden. Students can revisit their own answers."),
  ],
  [
    tr("How are extended answers graded?"),
    tr("Short answers are checked automatically. Teachers grade extended answers using their criteria. Scores stay provisional until reviewed."),
  ],
  [
    tr("Can I add formulas and photos?"),
    tr("Yes. The editor supports LaTeX with live preview and inline images. Assigned participants can access the images."),
  ],
  [
    tr("How does task generation work?"),
    tr("Using your topic and format DeepSeek drafts a question, answer and solution for teacher review. Availability depends on server settings."),
  ],
  [
    tr("What can I track?"),
    tr("Review individual attempts and answers. Charts show daily submissions and average graded scores for the selected filters."),
  ],
];

export async function PublicShell({ children }: { children: React.ReactNode }) {
 const tr=await serverText();
  return (
    <div className="public-site">
      <header className="public-header">
        <Link href="/" className="public-logo" aria-label={tr("EduVix — home")}>
          <img width="36" height="36" src="/icon.svg" alt="" />
          <strong>EduVix</strong>
        </Link>
        <nav aria-label={tr("About EduVix")}>
          <Link href="/features">{tr("Features")}</Link>
          <Link href="/#plans">{tr("Pricing")}</Link>
          <Link href="/about">{tr("About")}</Link>
          <Link href="/faq">{tr("FAQ")}</Link>
        </nav>
        <div className="actions">
          <LanguageSwitch/><PublicAccount />
          <Link className="button primary" href="/login?register=1">
            {tr("Try for free")}
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="public-footer">
        <Link href="/">EduVix</Link>
        <p>{tr("A workspace for teachers and students.")}</p>
        <nav aria-label={tr("Information")}>
<Link href="/legal">{tr("Legal documents (RU)")}</Link>
          <Link href="/features">{tr("Features")}</Link>
          <Link href="/about">{tr("About")}</Link>
          <Link href="/faq">{tr("FAQ")}</Link>
        </nav>
      </footer>
    </div>
  );
}
export async function Landing() {
 const tr=await serverText();
  return (
    <PublicShell>
      <section className="pitch">
        <div className="pitch-copy">
          <span className="folio">{tr("The independent tutor’s planner")}</span>
          <h1>
            {tr("Lessons in order.")}<br/><em>{tr("Time to teach.")}</em>
          </h1>
          <p>
            {tr("Plan your week, see who’s paid and send practice papers your students can solve on their phones.")}
          </p>
          <div className="actions">
            <Link className="button primary" href="/login?register=1">
              {tr("Try for free")}
            </Link>
            <Link className="button" href="#demo">
              {tr("Explore the planner ↓")}
            </Link>
          </div>
          <small>{tr("14 days free · No card required")}</small>
        </div>
        <div className="planner"><img src="/book-cat.svg" width="390" height="150" alt="" /><Preview /></div>
      </section>
      <section className="public-section process">
        <h2>{tr("From lesson to payment")}</h2>
        <div className="features-grid">
          {[
            [
              tr("Schedule"),
              tr("Plan recurring lessons. Move one lesson or reschedule the remaining series."),
            ],
            [
              tr("Student records"),
              tr("Keep goals, plans and private notes together. Share assignments by link."),
            ],
            [
              tr("Payment tracking"),
              tr("Record partial payments and refunds. Check balances before each lesson."),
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
        <h2>{tr("Pricing")}</h2>
        <div className="features-grid">
          {plans.map((p) => (
            <article className="card" key={p.name}>
              <h3>{p.name}</h3>
              <strong>{p.month} {tr("₽ / month")}</strong>
              <p>{p.year} {tr("₽ per year")}</p>
            </article>
          ))}
        </div>
        <p>
          {tr("All plans include the same features during testing. Renewals are manual, with no automatic charges.")}
        </p>
      </section>
      <section className="public-section">
        <h2>{tr("Common questions")}</h2>
        <FAQList items={faq(tr).slice(0, 3)} />
        <Link href="/faq">{tr("View all FAQs →")}</Link>
      </section>
      <section className="public-section">
        <h2>{tr("Schedule your first lesson")}</h2>
        <Link href="/login?register=1" className="button primary">
          {tr("Try for free")}
        </Link>
      </section>
    </PublicShell>
  );
}
export async function FAQList({ items }: { items?: string[][] }) {
 const tr=await serverText();
  return (
    <div className="faq-list">
      {(items ?? faq(tr)).map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
