import { notFound } from "next/navigation";
import { PublicShell } from "../../public-site";
import { documents, edition } from "../documents";
import styles from "./page.module.css";
import Link from "next/link";
type Props = { params: Promise<{ doc?: string[] }> };
async function current({ params }: Props) {
  const { doc = [] } = await params;
  if (doc.length > 1 || (doc.length && !Object.hasOwn(documents, doc[0])))
    notFound();
  return doc[0];
}
export async function generateMetadata(props: Props) {
  const key = await current(props);
  return {
    title: key ? documents[key][0] : "Документы EduVix",
    robots: { index: false, follow: false },
  };
}
export default async function Legal(props: Props) {
  const key = await current(props);
  const info = [
    ["Исполнитель и оператор", process.env.LEGAL_NAME],
    ["ИНН", process.env.LEGAL_INN],
    ["Регистрационные сведения", process.env.LEGAL_REGISTRATION],
    ["Адрес", process.env.LEGAL_ADDRESS],
    ["Поддержка", process.env.LEGAL_SUPPORT],
    ["Персональные данные", process.env.LEGAL_PRIVACY],
  ];
  return (
    <PublicShell>
      <div lang="ru" className={styles.wrap}>
        <aside>
          <Link href="/legal">Документы EduVix</Link>
          <nav aria-label="Правовые документы">
            {Object.entries(documents).map(([id, [title]], i) => (
              <Link
                key={id}
                href={"/legal/" + id}
                aria-current={key === id ? "page" : undefined}
              >
                <small>{String(i + 1).padStart(2, "0")}</small>
                {title}
              </Link>
            ))}
          </nav>
        </aside>
        <article>
          <small>Проект · {edition} · Не вступил в силу</small>
          <h1>{key ? documents[key][0] : "Документы EduVix"}</h1>
          {!key && (
            <p>
              Здесь собраны правила использования сервиса, обработки данных и
              будущих платежей. Тексты подготовлены для обсуждения. До
              утверждения редакции используйте только тестовые данные.
            </p>
          )}
          {key &&
            documents[key].slice(1).map(([title, body]) => (
              <section key={title}>
                <h2>{title}</h2>
                <p>{body}</p>
              </section>
            ))}
          {key === "details" ? (
            <dl>
              {info.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || "Пока не указано"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <Link href="/legal/details">Реквизиты и контакты →</Link>
          )}
        </article>
      </div>
    </PublicShell>
  );
}
