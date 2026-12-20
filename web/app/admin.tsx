"use client";
import {useText} from "./language";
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
 const tr=useText();
  const { data, error } = useData<Stats>("/admin/stats");
  return (
    <>
      <Heading tag={tr("Administration")} title={tr("Platform activity")} />
      <ErrorLine message={error} />
      {data ? (
        <Metrics
          items={[
            [tr("Accounts"), data.users],
            [tr("Active"), data.active],
            [tr("Teachers"), data.teachers],
            [tr("Students"), data.students],
            [tr("Assignments"), data.works],
            [tr("Submitted"), data.attempts],
            [tr("Submissions in 7 days"), data.recent],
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
 const tr=useText();
  const [selected, select] = useState<Account | null>(null);
  const [version, refresh] = useState(0);
  const [query, search] = useState("");
  const { data, error } = useData<Account[]>("/admin/users", version);
  const action = useAction();
  const { user } = useSession();
  const item = selected;
  const visible = data?.filter((v) =>
    (v.name + " " + v.email + " " + labels(tr)[v.role])
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <Heading tag={tr("Administration")} title={tr("Users")} />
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
          <h2>{item ? tr("Account settings") : tr("New account")}</h2>
          <label>
            {tr("Name")}
            <input
              name="name"
              required
              maxLength={80}
              defaultValue={item?.name}
            />
          </label>
          <label>
            {tr("Email")}
            <input
              name="email"
              type="email"
              required
              defaultValue={item?.email}
            />
          </label>
          <p className="muted">{tr("Role:")} {labels(tr)[item.role]}</p>
          <label>
            {item ? tr("New password") : tr("Password")}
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
              {tr("Active account")}
            </label>
          )}
          <div className="actions">
            <button className="button primary" disabled={action.busy}>
              {tr("Save account")}
            </button>
            <button
              type="button"
              className="button"
              onClick={() => select(null)}
            >
              {tr("Cancel")}
            </button>
          </div>
        </form>
      )}
      <label className="filter-select">
        {tr("Search")}
        <input
          type="search"
          placeholder={tr("Name, email or role")}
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
                    {v.email} · {labels(tr)[v.role]}
                  </p>
                </div>
                <span className={"pill " + (v.active ? "success" : "")}>
                  {v.active ? tr("Active") : tr("Disabled")}
                </span>
                <button
                  className="button"
                  onClick={() => {
                    action.clear();
                    select(v);
                    window.scrollTo(0, 0);
                  }}
                >
                  {tr("Edit")}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <Empty>{tr("No accounts found.")}</Empty>
        )
      ) : (
        !error && <Loading />
      )}
    </>
  );
}

type ProductData = {
 requests:{id:number;owner:number;plan:string;months:number;amount:number}[];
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
 const tr=useText();
  const [version, set] = useState(0);
  const { data, error } = useData<ProductData>("/admin/product", version);
  const action = useAction();
  const [saved, ok] = useState(false);
  if (!data) return <ErrorLine message={error} />;
  return (
    <section className="card stack">
      <h2>{tr("Product analytics")}</h2>
      <p>
        {Object.entries(data.metrics)
          .map(([k, n]) => k + " · " + n)
          .join(" / ")}
      </p>
      <details>
        <summary>{tr("All-time events")}</summary>
        {Object.entries(data.events).map(([k, n]) => (
          <p key={k}>
            {k} · {n}
          </p>
        ))}
      </details>
      <h2>{tr("Teacher access")}</h2>
      {data.requests.map(r=>{
        const teacher=data.teachers.find(v=>v.id===r.owner);
        if(!teacher)return null;
        const summary=[teacher.email,r.plan,r.months+" "+tr("mo."),r.amount/100+" ₽"].join(" · ");
        return <article className="card stack" key={r.id}>
          <strong>{summary}</strong>
          <button type="button" className="button" disabled={action.busy} onClick={()=>{
            if(confirm(tr("Confirm payment and activate")+" · "+summary+"?"))void action.run(async()=>{
              await api("/admin/subscription","POST",{action:"activate",owner:r.owner,id:r.id,revision:teacher.revision,key:"subscription-"+r.id,plan:r.plan,months:r.months,note:"Manual confirmation #"+r.id});set(v=>v+1);
            });
          }}>{tr("Confirm payment and activate")}</button>
        </article>
      })}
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
            confirm((tr("Extend access") + " ") + t.email + ((" " + tr("by")) + " ") + f.months + (" " + tr("mo.?")))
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
          {tr("Teacher")}
          <Select name="owner" required>
            {data.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.email} · {t.plan || tr("Trial")} {tr("until")}{" "}
                {(t.paid_until || t.trial_end).slice(0, 10)}
              </option>
            ))}
          </Select>
        </label>
        <div className="pair">
          <label>
            {tr("Pricing plan")}
            <Select name="plan">
              {plans.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </Select>
          </label>
          <label>
            {tr("Duration")}
            <Select name="months">
              <option value="1">{tr("Month")}</option>
              <option value="12">{tr("Year")}</option>
            </Select>
          </label>
        </div>
        <label>
          {tr("Reason")}
          <input name="note" maxLength={200} required />
        </label>
        <ErrorLine message={action.error} />
        {saved && <p role="status">{tr("Access extended")}</p>}
        <button disabled={action.busy} className="button primary">
          {tr("Activate manually")}
        </button>
      </form>
      <details>
        <summary>{tr("Recent activations")}</summary>
        {data.audit.map((a, i) => (
          <p key={i}>
            {a.created_at.slice(0, 10)} {tr("· Administrator №")}{a.actor} → №{a.owner}{" "}
            · {a.result.plan} · {a.result.months} {tr("mo. ·")} {a.result.reason}
          </p>
        ))}
      </details>
    </section>
  );
}
