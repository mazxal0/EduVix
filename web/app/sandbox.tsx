"use client";
import { useState } from "react";
import plans from "../plans.json";
import { useText } from "./language";
import { useAction, useData, ErrorLine } from "./ui";
import { api } from "./model";
import { Select } from "./select";
type Order = {
  id: string;
  amount: number;
  months: number;
  plan: string;
  created_at: string;
  status: "created" | "pending" | "canceled" | "succeeded";
};
const path = "/sandbox/orders";
export function Sandbox() {
  const t = useText(),
    a = useAction();
  const [v, reload] = useState(0),
    [index, set] = useState(0),
    [months, period] = useState(1),
    [key, save] = useState("");
  const { data, error } = useData<{ enabled: boolean; orders: Order[] }>(
    path,
    v,
  );
  if (error) return <ErrorLine message={error} />;
  if (!data?.enabled) return null;
  const plan = plans[index];
  const money = new Intl.NumberFormat(t("en-GB"), {
    style: "currency",
    currency: "RUB",
  });
  const labels = {
    created: t("Created"),
    pending: t("Pending payment"),
    canceled: t("Cancelled"),
    succeeded: t("Test completed"),
  };
  return (
    <div className="stack">
      <h3>{t("YooKassa sandbox")}</h3>
      <small>{t("Test cards only. No charges or access changes.")}</small>
      <Select
        aria-label={t("Pricing plan")}
        value={index}
        onChange={(e) => {
          set(+e.target.value);
          save("");
        }}
      >
        {plans.map((p, i) => (
          <option value={i} key={p.name}>
            {p.name}
          </option>
        ))}
      </Select>
      <Select
        aria-label={t("Duration")}
        value={months}
        onChange={(e) => {
          period(+e.target.value);
          save("");
        }}
      >
        <option value={1}>{t("Month")}</option>
        <option value={12}>{t("Year")}</option>
      </Select>
      <button
        className="button"
        disabled={a.busy}
        onClick={() =>
          void a.run(async () => {
            const id = key || crypto.randomUUID();
            save(id);
            const result = await api<{ url?: string }>(path, "POST", {
              plan: plan.name,
              months,
              key: id,
            });
            if (result.url) {
              location.assign(result.url);
              return;
            }
            save("");
            reload((x) => x + 1);
          })
        }
      >
        {t("Test payment")} ·{" "}
        {money.format(months === 1 ? plan.month : plan.year)}
      </button>
      <ErrorLine message={a.error} />
      {data.orders.map((o) => (
        <div key={o.id}>
          {new Date(o.created_at).toLocaleDateString(t("en-GB"))} · {o.plan} ·{" "}
          {money.format(o.amount / 100)} · {labels[o.status]}
          {o.status === "pending" && (
            <button
              className="button"
              disabled={a.busy}
              onClick={() =>
                void a.run(async () => {
                  await api(path + "/" + o.id + "/check", "POST");
                  reload((x) => x + 1);
                })
              }
            >
              {t("Check payment")}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
