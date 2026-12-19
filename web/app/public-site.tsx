import { Preview } from "./preview";
import plans from "../plans.json";
import Link from "next/link";
import { PublicAccount } from "./public-account";

export const faq = [
  [
    "Как начать преподавателю?",
    "Укажите тариф, добавьте ученика и запланируйте первое занятие. Для онлайн-проверки отправьте ученику ссылку-приглашение. Затем назначьте работу ученику или соберите набор по ссылке.",
  ],
  [
    "Какие предметы доступны?",
    "В расписание можно добавить любой предмет. Банк ЕГЭ поддерживает информатику и математику. Учитель задаёт номер, условие, формат ответа, баллы и критерии проверки.",
  ],
  [
    "Можно ли повторить работу?",
    "Количество попыток задаёт преподаватель. Каждая сдача сохраняется отдельно. Для работы с таймером новая попытка получает собственный отсчёт.",
  ],
  [
    "Когда видны правильные ответы?",
    "Преподаватель выбирает показ эталонов после каждой сдачи, после использования всех попыток или скрывает их. Ученик может вернуться к своим отправленным ответам.",
  ],
  [
    "Как проверяются развёрнутые решения?",
    "Короткие ответы проверяются автоматически. За развёрнутое решение преподаватель выставляет баллы по своим критериям. До проверки результат помечается как предварительный.",
  ],
  [
    "Можно ли добавить формулы и фотографии?",
    "Да. Редактор поддерживает LaTeX с предпросмотром и фотографии внутри условия. Изображения доступны участникам назначенной работы.",
  ],
  [
    "Что делает генератор заданий?",
    "По теме и формату DeepSeek готовит черновик условия, ответа и решения. Преподаватель проверяет его перед сохранением. Доступность генерации зависит от настройки сервиса.",
  ],
  [
    "Что показывает аналитика?",
    "В истории доступны отдельные попытки и ответы. Графики показывают средний результат проверенных попыток и число сдач по дням с учётом выбранных фильтров.",
  ],
];

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-site">
      <header className="public-header">
        <Link href="/" className="public-logo" aria-label="EduVix — главная">
          <img width="36" height="36" src="/icon.svg" alt="" />
          <strong>EduVix</strong>
        </Link>
        <nav aria-label="О проекте">
          <Link href="/features">Возможности</Link>
          <Link href="/#plans">Тарифы</Link>
          <Link href="/about">О нас</Link>
          <Link href="/faq">FAQ</Link>
        </nav>
        <div className="actions">
          <PublicAccount />
          <Link className="button primary" href="/login?register=1">
            Попробовать бесплатно
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="public-footer">
        <Link href="/">EduVix</Link>
        <p>Рабочее пространство для преподавателя и ученика.</p>
        <nav aria-label="Информация">
          <Link href="/features">Возможности</Link>
          <Link href="/about">О нас</Link>
          <Link href="/faq">Вопросы и ответы</Link>
        </nav>
      </footer>
    </div>
  );
}
export function Landing() {
  return (
    <PublicShell>
      <section className="pitch">
        <div>
          <h1>
            Все занятия, ученики и оплаты <em>в одном месте</em>
          </h1>
          <p>
            Планируйте занятия, контролируйте оплаты и следите за прогрессом
            учеников в едином рабочем пространстве преподавателя.
          </p>
          <div className="actions">
            <Link className="button primary" href="/login?register=1">
              Попробовать бесплатно
            </Link>
            <Link className="button" href="#demo">
              Открыть демоверсию
            </Link>
          </div>
          <small>14 дней бесплатно · Без банковской карты</small>
        </div>
        <Preview />
      </section>
      <section className="public-section">
        <h2>От первого занятия до оплаты</h2>
        <div className="features-grid">
          {[
            [
              "Расписание",
              "Создайте серию уроков. Переносите встречи по одной или меняйте весь оставшийся цикл.",
            ],
            [
              "Журнал ученика",
              "Храните план занятия, цель и личные заметки. Выдавайте работы по ссылке.",
            ],
            [
              "Учёт денег",
              "Записывайте частичные оплаты и возвраты. Проверяйте баланс перед следующим уроком.",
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
        <h2>Тарифы</h2>
        <div className="features-grid">
          {plans.map((p) => (
            <article className="card" key={p.name}>
              <h3>{p.name}</h3>
              <strong>{p.month} ₽ / месяц</strong>
              <p>{p.year} ₽ за год</p>
            </article>
          ))}
        </div>
        <p>
          На этапе тестирования функции всех планов одинаковы. Продление
          вручную, без автосписаний.
        </p>
      </section>
      <section className="public-section">
        <h2>Частые вопросы</h2>
        <FAQList items={faq.slice(0, 3)} />
        <Link href="/faq">Все вопросы и ответы →</Link>
      </section>
      <section className="public-section">
        <h2>Запланируйте первое занятие</h2>
        <Link href="/login?register=1" className="button primary">
          Попробовать бесплатно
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
