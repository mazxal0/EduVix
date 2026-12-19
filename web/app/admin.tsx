"use client";
import {Select} from "./select";
import plans from "../plans.json";

import { useState } from "react";
import { api, labels } from "./model";
import type { Account, Stats } from "./model";
import {
  Empty,
  ErrorLine,
  Heading,
  Loading,
  Metrics,
  useAction,
  useData,
  useSession,
} from "./ui";

export function AdminPage({ section }: { section: string }) {
  if (section === "users") return <Accounts />;

  return <AdminOverview />;
}
function AdminOverview() {
  const { data, error } = useData<Stats>("/admin/stats");
  return (
    <>
      <Heading tag="Администрирование" title="Активность платформы" />
      <ErrorLine message={error} />
      {data ? (
        <Metrics
          items={[
            ["Аккаунтов", data.users],
            ["Активных", data.active],
            ["Учителей", data.teachers],
            ["Учеников", data.students],
            ["Назначенных работ", data.works],
            ["Сданных работ", data.attempts],
            ["Сдач за 7 дней", data.recent],
          ]}
        />
      ) : (
        !error && <Loading />
      )}
      <Product />
    </>
  );
}
function Accounts() {
  const [selected, select] = useState<Account | null>(null);
  const [version, refresh] = useState(0);
  const [query, search] = useState("");
  const { data, error } = useData<Account[]>("/admin/users", version);
  const action = useAction();
  const { user } = useSession();
  const item = selected;
  const visible = data?.filter((v) =>
    (v.name + " " + v.email + " " + labels[v.role])
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <Heading tag="Администрирование" title="Пользователи" />
      <ErrorLine message={error} />
      <ErrorLine message={action.error} />
      {item && (
        <form
          className="form card narrow editor"
          key={item.id}
          onSubmit={(event) => {
            event.preventDefault();
            const f = new FormData(event.currentTarget);
            const body = {
              ...Object.fromEntries(f),
              ...(item && item.id !== user.id
                ? { active: f.get("active") === "on" }
                : {}),
            };
            void action.run(async () => {
              await api("/admin/users" + "/" + item.id, "PUT", body);
              select(null);
              refresh((v) => v + 1);
            });
          }}
        >
          <h2>{item ? "Настройки аккаунта" : "Новый аккаунт"}</h2>
          <label>
            Имя
            <input
              name="name"
              required
              maxLength={80}
              defaultValue={item?.name}
            />
          </label>
          <label>
            Электронная почта
            <input
              name="email"
              type="email"
              required
              defaultValue={item?.email}
            />
          </label>
          <p className="muted">Роль: {labels[item.role]}</p>
          <label>
            {item ? "Новый пароль" : "Пароль"}
            <input
              name="password"
              type="password"
              minLength={10}
              maxLength={72}
              autoComplete="new-password"
              required={!item}
            />
          </label>
          {item && item.id !== user.id && (
            <label className="check">
              <input
                name="active"
                type="checkbox"
                defaultChecked={item.active}
              />
              Аккаунт активен
            </label>
          )}
          <div className="actions">
            <button className="button primary" disabled={action.busy}>
              Сохранить аккаунт
            </button>
            <button
              type="button"
              className="button"
              onClick={() => select(null)}
            >
              Отмена
            </button>
          </div>
        </form>
      )}
      <label className="filter-select">
        Поиск
        <input
          type="search"
          placeholder="Имя, почта или роль"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {visible ? (
        visible.length ? (
          <div className="card">
            {visible.map((v) => (
              <div className="row admin-row" key={v.id}>
                <div>
                  <h3>{v.name}</h3>
                  <p className="muted">
                    {v.email} · {labels[v.role]}
                  </p>
                </div>
                <span className={"pill " + (v.active ? "success" : "")}>
                  {v.active ? "Активен" : "Отключён"}
                </span>
                <button
                  className="button"
                  onClick={() => {
                    action.clear();
                    select(v);
                    window.scrollTo(0, 0);
                  }}
                >
                  Настроить
                </button>
              </div>
            ))}
          </div>
        ) : (
          <Empty>Аккаунты не найдены.</Empty>
        )
      ) : (
        !error && <Loading />
      )}
    </>
  );
}

type ProductData = {
  teachers: {
    id: number;
    name: string;
    email: string;
    revision: number;
    plan: string;
    trial_end: string;
    paid_until: string;
  }[];
  audit: {
    owner: number;
    actor: number;
    created_at: string;
    result: { plan: string; months: number; reason: string };
  }[];
  metrics: Record<string, number>;
  events: Record<string, number>;
};
function Product() {
  const [version, set] = useState(0);
  const { data, error } = useData<ProductData>("/admin/product", version);
  const action = useAction();
  const [saved, ok] = useState(false);
  if (!data) return <ErrorLine message={error} />;
  return (
    <section className="card stack">
      <h2>Продуктовая аналитика</h2>
      <p>
        {Object.entries(data.metrics)
          .map(([k, n]) => k + " · " + n)
          .join(" / ")}
      </p>
      <details>
        <summary>События за всё время</summary>
        {Object.entries(data.events).map(([k, n]) => (
          <p key={k}>
            {k} · {n}
          </p>
        ))}
      </details>
      <h2>Доступ преподавателей</h2>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<
            string,
            string
          >;
          const t = data.teachers.find((v) => v.id === +f.owner)!;
          if (
            confirm("Продлить доступ " + t.email + " на " + f.months + " мес.?")
          )
            void action.run(async () => {
              await api("/admin/subscription", "POST", {
                ...f,
                months: +f.months,
                owner: t.id,
                revision: t.revision,
                key: crypto.randomUUID(),
                action: "activate",
              });
              ok(true);
              set((v) => v + 1);
            });
        }}
      >
        <label>
          Преподаватель
          <Select name="owner" required>
            {data.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.email} · {t.plan || "Пробный"} до{" "}
                {(t.paid_until || t.trial_end).slice(0, 10)}
              </option>
            ))}
          </Select>
        </label>
        <div className="pair">
          <label>
            Тариф
            <Select name="plan">
              {plans.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </Select>
          </label>
          <label>
            Срок
            <Select name="months">
              <option value="1">Месяц</option>
              <option value="12">Год</option>
            </Select>
          </label>
        </div>
        <label>
          Основание
          <input name="note" maxLength={200} required />
        </label>
        <ErrorLine message={action.error} />
        {saved && <p role="status">Доступ продлён</p>}
        <button disabled={action.busy} className="button primary">
          Активировать вручную
        </button>
      </form>
      <details>
        <summary>Последние активации</summary>
        {data.audit.map((a, i) => (
          <p key={i}>
            {a.created_at.slice(0, 10)} · Администратор №{a.actor} → №{a.owner}{" "}
            · {a.result.plan} · {a.result.months} мес. · {a.result.reason}
          </p>
        ))}
      </details>
    </section>
  );
}
