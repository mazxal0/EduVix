import { Select } from "./select";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ErrorLine } from "./ui";
import { type Work } from "./model";
import {
  balance,
  balanceLabel,
  cents,
  dateLabel,
  local,
  pupil,
  rub,
  pending,
  states,
  kinds,
  methods,
  type Tools,
  type Panel,
  type Info,
  type Pupil,
} from "./studio-model";
import { PersonalInvite } from "./links";
import { Pencil, Plus, Wallet } from "lucide-react";
import { LessonRows, Entries, Initials } from "./reports";
const zones = Array.from(
  new Set([
    "Europe/Moscow",
    "Asia/Yekaterinburg",
    "Asia/Novosibirsk",
    "UTC",
    ...Intl.supportedValuesOf("timeZone"),
  ]),
);
const options = (o: Info) =>
  Object.entries(o).map(([v, n]) => (
    <option key={v} value={v}>
      {n}
    </option>
  ));
function Amount({
  label,
  value,
  name = "rate",
  positive = false,
}: {
  label: string;
  value?: number;
  name?: string;
  positive?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        required
        type="number"
        step="0.01"
        min={positive ? "0.01" : "0"}
        max="10000000"
        name={name}
        defaultValue={value == null ? "" : value / 100}
        inputMode="decimal"
      />
    </label>
  );
}
function Duration({ value }: { value: number }) {
  return (
    <label>
      Длительность, мин
      <input
        required
        name="duration"
        type="number"
        min={5}
        max={720}
        defaultValue={value}
      />
    </label>
  );
}
function Format({ info }: { info?: Info }) {
  return (
    <>
      <label>
        Формат
        <Select name="format" defaultValue={info?.format}>
          <option>Онлайн</option>
          <option>Очно</option>
        </Select>
      </label>
      <label>
        Ссылка на встречу
        <input
          type="url"
          name="link"
          defaultValue={info?.link}
          placeholder="https://"
        />
      </label>
    </>
  );
}
const fields = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Info;
};
export function SettingsForm({
  data,
  send,
  busy,
  error,
  onboard = false,
}: Tools & { onboard?: boolean }) {
  const s = data.settings;
  return (
    <form
      className="form"
      onSubmit={(e) => {
        const f = fields(e);
        send(
          {
            action: onboard ? "onboard" : "settings",
            subject: f.subject,
            rate: cents(f.rate),
            duration: +f.duration,
            size: +f.size,
            zone: f.zone,
            dayStart: +f.dayStart,
            dayEnd: +f.dayEnd,
            step: +f.step,
          },
          onboard ? { type: "pupil" } : undefined,
        );
      }}
    >
      {!onboard && <h2>Параметры занятий</h2>}
      <label>
        Предметы
        <input
          maxLength={80}
          name="subject"
          defaultValue={s.subject}
          placeholder="Например, математика"
        />
      </label>
      <div className="pair">
        <Amount label="Тариф за занятие, ₽" value={s.rate} />
        <Duration value={s.duration} />
      </div>
      <label>
        Сколько у вас учеников?
        <input
          type="number"
          name="size"
          min={0}
          max={10000}
          defaultValue={s.size || ""}
        />
      </label>
      <label>
        Часовой пояс
        <Select name="zone" defaultValue={s.zone}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </Select>
      </label>
      <details open={!onboard}>
        <summary>Рабочие часы</summary>
        <div className="pair">
          <label>
            Начало
            <input
              required
              type="number"
              min={0}
              max={23}
              name="dayStart"
              defaultValue={s.day_start}
            />
          </label>
          <label>
            Конец
            <input
              required
              type="number"
              name="dayEnd"
              min={1}
              max={24}
              defaultValue={s.day_end}
            />
          </label>
        </div>
        <label>
          Шаг календаря
          <Select name="step" defaultValue={s.step}>
            {[15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n} мин
              </option>
            ))}
          </Select>
        </label>
      </details>
      <ErrorLine message={error} />
      <button className="button primary" disabled={busy}>
        {onboard ? "Продолжить к ученику" : "Сохранить настройки"}
      </button>
      {onboard && (
        <>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() =>
              send({
                action: "onboard",
                subject: s.subject,
                rate: s.rate,
                duration: s.duration,
                size: s.size,
                zone: s.zone,
                dayStart: s.day_start,
                dayEnd: s.day_end,
                step: s.step,
              })
            }
          >
            Пропустить
          </button>
          <Link href="/#demo" target="_blank">
            Посмотреть демоверсию
          </Link>
        </>
      )}
    </form>
  );
}
export function Editor(props: Tools & { panel: Panel; works: Work[] }) {
  const { panel, data, open, send, error, busy } = props;
  const { type, l, p } = panel,
    s = data.settings;
  const [id, choose] = useState(l?.pupil ?? p?.id ?? 0);
  const [kind, change] = useState("payment");
  const [scope, setScope] = useState("one");
  const selected = pupil(data, id) as Pupil | undefined;
  const list = data.pupils.filter(
    (v) => !v.archived || v.id === id || type === "payment",
  );
  if (type === "onboard") return <SettingsForm {...props} onboard />;
  if (type === "view" && p) return <PupilProfile {...props} p={p} />;
  if (!list.length && type !== "pupil")
    return (
      <div className="stack">
        <p>Для начала добавьте ученика.</p>
        <button
          className="button primary"
          onClick={() => open({ type: "pupil", date: type })}
        >
          Добавить ученика
        </button>
      </div>
    );
  const select = (
    <label>
      Ученик
      <Select
        searchable
        required
        value={id || ""}
        onChange={(e) => choose(+e.target.value)}
      >
        <option value="" disabled>
          Выберите ученика
        </option>
        {list.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
            {v.archived ? " · архив" : ""}
          </option>
        ))}
      </Select>
    </label>
  );
  const method = (
    <label>
      Способ оплаты
      <Select name="method" defaultValue="transfer">
        {options(methods)}
      </Select>
    </label>
  );
  const cost = l && l.pupil === id ? l.price : (selected?.rate ?? s.rate);
  const info = l?.info ?? selected?.info;
  const start =
    panel.date ??
    (l
      ? local(l.starts, s.zone)
      : local(Date.now() + 3600000, s.zone).slice(0, 13) + ":00");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    const f = fields(e);
    if (type === "pupil") {
      const { name, subject, rate, duration, future, archived, ...fields } = f;
      send(
        {
          action: type,
          id: p?.id,
          name,
          subject,
          duration: +duration,
          rate: cents(rate),
          archived: !!archived,
          future: !!future,
          info: fields,
        },
        panel.date ? { type: panel.date } : !p ? { type: "view" } : undefined,
      );
    }
    if (type === "lesson") {
      const { subject, starts, price, duration, repeat, ...other } = f;
      send({
        action: type,
        id: l?.id,
        pupil: id,
        subject,
        starts,
        duration: +duration,
        repeat: +repeat || 1,
        price: cents(price),
        scope,
        info: other,
      });
    }
    if (
      type === "payment" &&
      (kind !== "payment"
        ? confirm(kinds[kind] + " · " + rub(cents(f.amount)) + "?")
        : true)
    )
      send({
        action: type,
        pupil: id,
        amount: cents(f.amount),
        kind,
        method: f.method,
        note: f.note,
      });
    if (type === "finish") {
      const { paid, method, ...info } = f;
      send({ action: type, id: l?.id, paid: !!paid, method, info });
    }
  };
  const done = l?.state === "done";
  return (
    <form className="form" onSubmit={submit}>
      {type === "pupil" && (
        <>
          <label>
            Имя и фамилия
            <input
              required
              name="name"
              maxLength={100}
              defaultValue={p?.name}
            />
          </label>
          <label>
            Предмет
            <input
              name="subject"
              maxLength={80}
              defaultValue={p?.subject ?? s.subject.split(",")[0]}
            />
          </label>
          <div className="pair">
            <Amount label="Тариф, ₽" value={p?.rate ?? s.rate} />
            <Duration value={p?.duration ?? s.duration} />
          </div>
          {p && (
            <label className="check">
              <input type="checkbox" name="future" />
              Обновить тариф будущих занятий
            </label>
          )}
          <Format info={p?.info} />
          <details>
            <summary>Контакты, цели и заметки</summary>
            <div className="stack">
              {optionsFields(p)}
              <label>
                Часовой пояс
                <Select name="zone" defaultValue={p?.info.zone ?? s.zone}>
                  {zones.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </Select>
              </label>
              <label>
                Дата начала
                <input
                  type="date"
                  name="since"
                  defaultValue={
                    p?.info.since ?? local(Date.now(), s.zone).slice(0, 10)
                  }
                />
              </label>
              <label>
                Цвет
                <input
                  type="color"
                  name="color"
                  defaultValue={p?.info.color || "#5b5bd6"}
                />
              </label>
              <label>
                Личные заметки
                <textarea name="notes" defaultValue={p?.info.notes} />
              </label>
            </div>
          </details>
          {p && (
            <label className="check">
              <input
                type="checkbox"
                name="archived"
                defaultChecked={p.archived}
              />
              В архиве
            </label>
          )}
        </>
      )}
      {type === "payment" && (
        <>
          {select}
          {selected && <p>{balanceLabel(balance(data.ledger, id))}</p>}
          <label>
            Тип операции
            <Select value={kind} onChange={(e) => change(e.target.value)}>
              {options({
                payment: "Оплата или аванс",
                refund: "Возврат",
                credit: "Корректировка в пользу ученика",
                debit: "Дополнительное начисление",
              })}
            </Select>
          </label>
          <Amount name="amount" label="Сумма, ₽" positive />
          {method}
          <label>
            Комментарий
            <input
              required={["credit", "debit"].includes(kind)}
              name="note"
              maxLength={400}
            />
          </label>
        </>
      )}
      {type === "lesson" && done && l && (
        <>
          <h3>
            {selected?.name} · {l.subject}
          </h3>
          <p>
            {local(l.starts, s.zone).replace("T", " ")} · {rub(l.price)}
          </p>
          {Object.entries(l.info).map(([k, v]) =>
            v ? (
              <p key={k}>
                <b>{infoTitles[k] || k}</b> {v}
              </p>
            ) : null,
          )}
        </>
      )}
      {type === "lesson" && !done && (
        <>
          {l && l.id > 0 && pending(l) && (
            <button
              type="button"
              className="button primary"
              onClick={() => open({ type: "finish", l })}
            >
              Завершить занятие
            </button>
          )}
          {select}
          <label>
            Дата и время · {s.zone}
            <input
              required
              type="datetime-local"
              name="starts"
              defaultValue={start}
            />
          </label>
          <div className="stack" key={id}>
            <label>
              Предмет
              <input
                name="subject"
                maxLength={80}
                required
                defaultValue={
                  l && l.pupil === id
                    ? l.subject
                    : (selected?.subject ?? s.subject.split(",")[0])
                }
              />
            </label>
            <div className="pair">
              <Amount name="price" label="Стоимость, ₽" value={cost} />
              <Duration
                value={
                  l && l.pupil === id
                    ? l.duration
                    : (selected?.duration ?? s.duration)
                }
              />
            </div>
            <label>
              Тема
              <input name="topic" defaultValue={l?.info.topic} />
            </label>
            {!l?.id && (
              <label>
                Повторять еженедельно
                <Select name="repeat" defaultValue={1}>
                  <option value={1}>Без повторов</option>
                  {Array.from({ length: 103 }, (_, i) => (
                    <option key={i} value={i + 2}>
                      {i + 2} нед.
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <Format info={info} />
            <label>
              План занятия
              <textarea name="plan" defaultValue={l?.info.plan} />
            </label>
          </div>
          {!!l?.id && (
            <label>
              Применить изменения
              <Select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="one">К этому занятию</option>
                <option value="future">К этому и следующим</option>
                <option value="all">Ко всей открытой серии</option>
              </Select>
            </label>
          )}
        </>
      )}
      {type === "finish" && l && (
        <>
          <h3>
            {selected?.name} · {rub(cost)}
          </h3>
          {["result", "performance", "repeat", "homework"].map((k) => (
            <label key={k}>
              {infoTitles[k]}
              <input name={k} />
            </label>
          ))}
          <label className="check">
            <input type="checkbox" name="paid" />
            Получена новая оплата {rub(cost)}
          </label>
          {method}
          <Link target="_blank" href="/teacher/constructor">
            Выдать работу через конструктор ↗
          </Link>
        </>
      )}
      <ErrorLine message={error} />
      {!done && (
        <button className="button primary" disabled={busy}>
          {type === "payment"
            ? "Записать операцию"
            : type === "finish"
              ? "Провести занятие"
              : type === "lesson"
                ? "Сохранить занятие"
                : "Сохранить ученика"}
        </button>
      )}
      {l && l.id > 0 && type === "lesson" && (
        <>
          <button
            type="button"
            className="button"
            onClick={() =>
              open({
                type: "lesson",
                l: { ...l, id: 0, state: "planned" },
                date: start,
              })
            }
          >
            Копировать
          </button>
          {pending(l) && (
            <details>
              <summary>Отмена или пропуск</summary>
              {["cancelled", "student_cancelled", "missed"].map((state) => (
                <button
                  type="button"
                  disabled={busy}
                  key={state}
                  className="button danger"
                  onClick={() => {
                    if (
                      confirm(
                        states[state] +
                          " · " +
                          (scope === "one"
                            ? "одно занятие"
                            : "выбранная часть серии") +
                          "?",
                      )
                    )
                      send({ action: "cancel", id: l.id, state, scope });
                  }}
                >
                  {states[state]}
                </button>
              ))}
            </details>
          )}
        </>
      )}
    </form>
  );
}
const infoTitles: Info = {
  plan: "План",
  topic: "Тема",
  format: "Формат",
  link: "Встреча",
  result: "Что прошли?",
  performance: "Как справился ученик?",
  repeat: "Что повторить?",
  homework: "Домашнее задание",
};
function optionsFields(p?: Pupil) {
  return Object.entries({
    grade: "Класс",
    goal: "Цель",
    phone: "Контакт ученика",
    parent: "Контакт родителя",
    tags: "Теги",
  }).map(([key, title]) => (
    <label key={key}>
      {title}
      <input name={key} defaultValue={p?.info[key]} />
    </label>
  ));
}

function PupilProfile(props: Tools & { p: Pupil; works: Work[] }) {
  const { data, p, open } = props;
  const lessons = data.lessons.filter((l) => l.pupil === p.id),
    entries = data.ledger.filter((e) => e.pupil === p.id);
  const count = lessons.filter((l) => l.state === "done").length;
  const next = lessons.find(
    (l) => pending(l) && Date.parse(l.starts) >= Date.now(),
  );
  const [tab, set] = useState(0);
  return (
    <div className="pupil-detail stack">
      <header className="pupil-title">
        <Initials p={p} />
        <div>
          <h3>{p.name}</h3>
          <span>
            {[p.subject, rub(p.rate) + " / " + p.duration + " мин"]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        <button
          className="icon-btn"
          title="Изменить"
          aria-label="Изменить"
          onClick={() => open({ type: "pupil", p })}
        >
          <Pencil size={17} />
        </button>
      </header>
      <div className="actions">
        {!p.archived && (
          <button
            className="button primary"
            onClick={() => open({ type: "lesson", p })}
          >
            <Plus size={16} />
            Добавить занятие
          </button>
        )}
        <button className="button" onClick={() => open({ type: "payment", p })}>
          <Wallet size={16} />
          Записать оплату
        </button>
      </div>
      <div className="subtabs">
        {["Обзор", "Занятия", "Финансы", "Заметки"].map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => set(i)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <PersonalInvite
            p={p}
            reload={props.reload}
            zone={data.settings.zone}
          />
          <div className="profile-summary">
            <h3>{balanceLabel(balance(entries, p.id))}</h3>
            <p>Проведено занятий · {count}</p>
            <p>
              Получено ·{" "}
              {rub(
                entries
                  .filter((e) => ["payment", "refund"].includes(e.kind))
                  .reduce((a, b) => a + b.amount, 0),
              )}
            </p>
            {next && (
              <p>
                Следующее занятие ·{" "}
                {dateLabel(local(next.starts, data.settings.zone))} в{" "}
                {local(next.starts, data.settings.zone).slice(11)}
              </p>
            )}
            {Object.entries({
              phone: "Контакт",
              parent: "Родитель",
              grade: "Класс",
              goal: "Цель",
              tags: "Теги",
              since: "С начала обучения",
            }).map(([k, v]) =>
              p.info[k] ? (
                <p key={k}>
                  {v} · {p.info[k]}
                </p>
              ) : null,
            )}
          </div>
        </>
      )}
      {tab === 1 && <LessonRows {...props} rows={lessons} dates />}
      {tab === 2 && <Entries data={data} rows={entries} />}
      {tab === 3 && <p>{p.info.notes || "Заметок пока нет"}</p>}
    </div>
  );
}
