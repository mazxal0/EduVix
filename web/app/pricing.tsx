"use client";
import { useState } from "react";
import plans from "../plans.json";
import { useText } from "./language";
export function Pricing() {
  const t = useText();
  const [annual, set] = useState(false);
  const money = new Intl.NumberFormat(t("en-GB"), {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  });
  return (
    <>
      <div className="actions" style={{ marginBlock: 24 }}>
        {[false, true].map((year) => (
          <button
            type="button"
            className={"button" + (year === annual ? " primary" : "")}
            key={String(year)}
            aria-pressed={year === annual}
            onClick={() => set(year)}
          >
            {year ? t("Year") : t("Month")}
          </button>
        ))}
      </div>
      <div className="features-grid">
        {plans.map((p) => (
          <article key={p.name} className="card">
            <h3>{p.name}</h3>
            <strong>
              {money.format(annual ? p.year : p.month)} ·{" "}
              {annual ? t("Year") : t("Month")}
            </strong>
            <p>
              {t("Image storage")} · {p.storageMiB} {t("MiB")}
            </p>
          </article>
        ))}
      </div>
      <p>
        {t(
          "All tools are included. Trial: 14 days with 512 MiB. Prices are provisional. Online payment is disabled.",
        )}
      </p>
      <a href="/legal/payment">{t("Payment terms (RU)")} ↗</a>
    </>
  );
}
