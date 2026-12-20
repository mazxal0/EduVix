"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw, Search } from "lucide-react";
import { useText } from "./language";
import {api} from "./model";
import { useAction, Heading, ErrorLine, Loading, useData } from "./ui";
import { type Tools, rub } from "./studio-model";
import { Select } from "./select";
import css from "./leads.module.css";
const stages = [
  "new",
  "confirmed",
  "attended",
  "linked",
  "won",
  "lost",
] as const;
type Stage = (typeof stages)[number];
type Lead = {
  id: number;
  name: string;
  email: string;
  stage: Stage;
  source: string;
  starts: string;
  duration: number;
  memo: string;
  pupil?: number;
  promo:string; discount:number;
  sale?: number;
  total?: number;
  left_count?: number;
  sold_at?: string;
  attended_count: number;
};
function Campaigns({version}:{version:number}){
 const t=useText(), action=useAction(), [rev,refresh]=useState(0);
 const path="/teacher/campaigns";
 const page=useData<{slug?:string;published:boolean}>("/teacher/page");
 const {data,error}=useData<{code:string;discount:number;active:boolean;bookings:number;sales:number}[]>(path,rev+version);
 const save=(code:string,discount:number,active:boolean)=>void action.run(async()=>{
   await api(path,"POST",{code,discount,active});refresh(x=>x+1);
 });
 return <details className="card">
 <summary>{t("Promo codes and referrals")}</summary>
 <form className="form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save(String(f.get("code")),Number(f.get("discount")),true)}}>
 <label>{t("Promo code")}<input required name="code" pattern="[a-zA-Z0-9_\\-]{3,24}" placeholder="SPRING25"/></label>
 <label>{t("Discount, %")}<input type="number" name="discount" min={1} max={90} required defaultValue={10}/></label>
 <button className="button" disabled={action.busy}>{t("Save")}</button></form>
 <ErrorLine message={action.error||error}/>
 {data?.map(c=><article key={c.code} className="stack">
 <strong>{c.code} · −{c.discount}%</strong>
 <small>{t("Sales / requests")} · {c.sales}/{c.bookings}</small>
 {c.active&&(page.data?.published?<label>{t("Referral link")}<input style={{width:"100%"}} readOnly onFocus={e=>e.target.select()} value={location.origin+"/t/"+page.data.slug+"?ref="+c.code+"&utm_source=ref_"+c.code.toLowerCase()}/></label>:<Link href="/teacher/settings">{t("Publish tutor page")}</Link>)}
 <button className="button" disabled={action.busy} onClick={()=>save(c.code,c.discount,!c.active)}>{c.active?t("Pause code"):t("Resume code")}</button>
 </article>)}</details>
}

export function Leads({
  version,
  now,
  data,
  open,
  send,
  reload,
  busy,
}: Tools & { version: number; now: number }) {
  const t = useText(),
    [filter, set] = useState<Stage | "all">("all"),
    [q, search] = useState(""),
    [focus, select] = useState<number>();
  const { data: fresh, error } = useData<Lead[]>("/teacher/leads", version);
  const [last, remember] = useState<Lead[]>();
  useEffect(() => {
    if (fresh) remember(fresh);
  }, [fresh]);
  const rows = fresh ?? last;
  const [clock, setClock] = useState(Date.now);
  const names = {
    all: t("All"),
    new: t("New request"),
    confirmed: t("Confirmed"),
    attended: t("Trial held"),
    linked: t("Awaiting payment"),
    won: t("Package sold"),
    lost: t("Closed without sale"),
  };
  const date = (v: string) =>
    new Date(v).toLocaleString(t("en-GB"), {
      timeZone: data.settings.zone,
      dateStyle: "medium",
      timeStyle: "short",
    });
  const list = rows?.filter(
    (r) =>
      (filter === "all" || filter === r.stage) &&
      [r.name, r.email, r.source]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const sources = new Map<string,{requests:number; sold:number; returned:number}>();
  for (const lead of rows ?? []) {
    const key = lead.source || t("Untagged");
    const stats = sources.get(key) ?? {requests:0,sold:0,returned:0};
    stats.requests++;
    if (lead.stage === "won") {
      stats.sold++;
      if (lead.attended_count >= 2) stats.returned++;
    }
    sources.set(key,stats);
  }
  const sales = rows?.filter((r) => r.stage === "won") ?? [];
  const current = list?.find((r) => r.id === focus) ?? list?.[0];
  const p = data.pupils.find((p) => p.id === current?.pupil);
  const advance = (state: string, extra: Record<string, unknown> = {}) => {
    if (state !== "note") {
      set("all");
      select(current?.id);
    }
    send({ action: "lead", lead: current?.id, state, ...extra });
  };
  const starts = current ? Date.parse(current.starts) : 0;
  useEffect(() => {
    const ms = starts - Date.now();
    if (ms <= 0) {
      setClock(Date.now());
      return;
    }
    const timer = setTimeout(
      () => setClock(Date.now()),
      Math.min(2147483647, ms + 100),
    );
    return () => clearTimeout(timer);
  }, [starts]);
  const started = current && starts <= Math.max(now, clock);
  return (
    <>
      <Heading
        title={t("Leads")}
        action={
          <div className="actions">
            <button
              aria-label={t("Refresh leads")}
              className="button"
              onClick={reload}
            >
              <RefreshCw size={16} />
            </button>
            <Link className="button" href="/teacher/settings">
              {t("Trial lessons")} <ArrowUpRight size={16} />
            </Link>
          </div>
        }
      />
      <Campaigns version={version}/>
      <ErrorLine message={error} />
      {!rows && !error && <Loading />}
      {rows && (
        <div className={css.root}>
          <div className={css.summary}>
            <div>
              <small>{t("Bookings")}</small>
              <strong>{rows.length}</strong>
            </div>
            <div>
              <small>{t("Booking conversion")}</small>
              <strong>
                {rows.length
                  ? Math.round((sales.length * 100) / rows.length) + "%"
                  : "—"}
              </strong>
            </div>
            <div>
              <small>{t("Package sales")}</small>
              <strong>
                {rub(sales.reduce((n, r) => n + (r.sale || 0), 0))}
              </strong>
            </div>
          </div>
          {sources.size>0 && <details>
            <summary>{t("Conversion by source")}</summary>
            {Array.from(sources,([source,s])=><div key={source} data-testid="source-summary" className={css.summary}>
              <b>{source}</b>
              <span>{s.sold}/{s.requests} · {Math.round(s.sold*100/s.requests)}%<br/><small>{t("Sales / requests")}</small></span>
              <span>{s.sold ? s.returned+"/"+s.sold : "—"}<br/><small>{t("Attended 2+ classes after purchase")}</small></span>
            </div>)}
          </details>}
          <div className={css.tabs}>
            {(["all", ...stages] as const).map((s) => (
              <button
                key={s}
                aria-pressed={filter === s}
                onClick={() => set(s)}
              >
                {names[s]}{" "}
                <b>
                  {s === "all"
                    ? rows.length
                    : rows.filter((r) => r.stage === s).length}
                </b>
              </button>
            ))}
          </div>
          {!rows.length ? (
            <p>
              {t(
                "Publish your page and offer a trial slot to receive bookings.",
              )}
            </p>
          ) : (
            <div className={css.split}>
              <div>
                <label className={css.search}>
                  <Search size={16} />
                  <input
                    aria-label={t("Search leads")}
                    placeholder={t("Name, email or source")}
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <div className={css.list}>
                  {list?.map((r) => (
                    <button
                      key={r.id}
                      aria-pressed={current?.id === r.id}
                      onClick={() => select(r.id)}
                    >
                      <strong>{r.name}</strong>
                      <small>{names[r.stage]}</small>
                      <span>{date(r.starts)}</span>
                    </button>
                  ))}
                  {!list?.length && <p>{t("No results")}</p>}
                </div>
              </div>
              {current && (
                <article
                  key={current.id}
                  className={"card stack " + css.detail}
                >
                  <header>
                    <small>
                      {names[current.stage]} · {current.source || t("Untagged")}
                      {current.promo && <b> · {current.promo} −{current.discount}%</b>}
                    </small>
                    <h2>{current.name}</h2>
                    <a href={"mailto:" + encodeURIComponent(current.email)}>
                      {current.email}
                    </a>
                  </header>
                  <div>
                    {date(current.starts)} · {current.duration} {t("min.")}
                    <br />
                    <small>{data.settings.zone}</small>
                  </div>
                  {current.sale && (
                    <p>
                      <b>{rub(current.sale)}</b> · {current.left_count} /{" "}
                      {current.total} {t("Lessons left")}
                      <br />
                      {current.sold_at && date(current.sold_at)}
                    </p>
                  )}
                  <div className="actions">
                    {current.stage === "new" && (
                      <button
                        disabled={busy}
                        className="button primary"
                        onClick={() => advance("confirmed")}
                      >
                        {t("Confirm trial")}
                      </button>
                    )}
                    {["new", "confirmed"].includes(current.stage) && (
                      <button
                        disabled={busy || !started}
                        className="button"
                        onClick={() => advance("attended")}
                      >
                        {t("Mark trial held")}
                      </button>
                    )}
                    {p && (
                      <button
                        className="button"
                        onClick={() => open({ type: "view", p })}
                      >
                        {t("Student record")} · {p.name}
                      </button>
                    )}
                    {p && current.stage === "linked" && (
                      <button
                        disabled={busy || p.archived}
                        className="button primary"
                        onClick={() =>
                          open({ type: "payment", lead: current.id, discount: current.discount, p })
                        }
                      >
                        {t("Record package sale")}
                      </button>
                    )}
                    {started &&
                      current.stage !== "won" &&
                      current.stage !== "lost" && (
                        <button
                          disabled={busy}
                          className="button"
                          onClick={() => {
                            if (confirm(t("Close without a purchase?")))
                              advance("lost");
                          }}
                        >
                          {t("Close lead")}
                        </button>
                      )}
                  </div>
                  {current.stage === "attended" && (
                    <form
                      className="form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        advance("linked", {
                          pupil: Number(
                            new FormData(e.currentTarget).get("pupil"),
                          ),
                        });
                      }}
                    >
                      <label>
                        {t("Student record")}
                        <Select name="pupil" required defaultValue="">
                          <option disabled value="">
                            {t("Choose a record")}
                          </option>
                          <option value="0">
                            {t("Create student record")}
                          </option>
                          {data.pupils
                            .filter((p) => !p.archived)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} · #{p.id}
                              </option>
                            ))}
                        </Select>
                      </label>
                      <button disabled={busy} className="button primary">
                        {t("Link record")}
                      </button>
                    </form>
                  )}
                  <form
                    className="form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      advance("note", {
                        note: new FormData(e.currentTarget).get("note"),
                      });
                    }}
                  >
                    <label>
                      {t("Private note")}
                      <textarea
                        name="note"
                        maxLength={500}
                        defaultValue={current.memo}
                      />
                    </label>
                    <button className="button" disabled={busy}>
                      {t("Save note")}
                    </button>
                  </form>
                </article>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
