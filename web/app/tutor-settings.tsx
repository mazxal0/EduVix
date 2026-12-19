"use client";
import {Trials} from "./trials";
import {useText} from "./language";
import { useState } from "react";
import { api } from "./model";
import { useAction, useData, ErrorLine, Loading } from "./ui";
import { TutorCard, type Tutor } from "./tutor";

function BotSettings(){
 const t=useText(),a=useAction();
 const [version,refresh]=useState(0),[link,setLink]=useState("");
 const {data,error}=useData<{enabled:boolean;linked:boolean}>("/teacher/telegram",version);
 return <details><summary>{t("Telegram reminders")}</summary>
 {data?.linked?<button className="button" onClick={()=>void a.run(async()=>{await api("/teacher/telegram","DELETE");setLink("");refresh(v=>v+1)})}>{t("Disconnect Telegram")}</button>:
 data?.enabled?link?<div className="actions"><a href={link} target="_blank" rel="noreferrer">{t("Open Telegram and press Start within 10 minutes")}</a><button className="button" onClick={()=>{setLink("");refresh(v=>v+1)}}>{t("Check connection")}</button></div>:<button className="button" disabled={a.busy} onClick={()=>void a.run(async()=>setLink((await api<{url:string}>("/teacher/telegram","POST")).url))}>{t("Connect Telegram")}</button>:<p>{t("The bot is not configured on this server.")}</p>}
 <ErrorLine message={error||a.error}/></details>
}

type PageData = { slug?: string; profile?: Tutor; published?: boolean };

export function TutorSettings() {
 const tr=useText();
  const { data, error } = useData<PageData>("/teacher/page");
  return (
    <>
      <BotSettings/>
<h2>{tr("Public tutor page")}</h2>
      {error ? (
        <ErrorLine message={error} />
      ) : data ? (
        <Editor initial={data} />
      ) : (
        <Loading />
      )}
    </>
  );
}

function Editor({ initial }: { initial: PageData }) {
 const tr=useText();
  const [saved, save] = useState(initial);
  const [slug, address] = useState(initial.slug ?? "");
  const [profile, edit] = useState<Tutor>(
    initial.profile ?? {
      name: "",
      subject: "",
      bio: "",
      offer: "",
      telegram: "",
    },
  );
  const [notice, report] = useState("");
  const action = useAction();
  const domain=process.env.NEXT_PUBLIC_TUTOR_DOMAIN||"eduvix.ru";
 const url = saved.slug ? (location.hostname===domain?"https://"+saved.slug+"."+domain:location.origin + "/t/" + saved.slug) : "";
  const field = (key: keyof Tutor, maxLength: number) => ({
    value: profile[key],
    maxLength,
    required: key !== "offer" && key !== "telegram",
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      edit({ ...profile, [key]: event.target.value });
      report("");
    },
  });
  return (
    <>
      <p className="muted">
        {saved.published ? tr("Published") : tr("Private")} {tr("· Only the details you enter here can appear on this page.")}
      </p>
      {saved.published && (
        <div className="actions">
          <a href={url} target="_blank" rel="noopener noreferrer">
            {tr("View page ↗")}
          </a>
          <button
            className="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                report(tr("Link copied"));
              } catch {
                report(url);
              }
            }}
          >
            {tr("Copy link")}
          </button>
          <button
            className="button"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api("/teacher/page", "DELETE");
                save({ ...saved, published: false });
                report(tr("Page hidden"));
              })
            }
          >
            {tr("Unpublish")}
          </button>
        </div>
      )}
      <details>
        <summary>{saved.slug ? tr("Edit page") : tr("Create tutor page")}</summary>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            const publish =
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "publish";
            if (
              publish &&
              !saved.published &&
              !confirm(tr("Publish these details for anyone with the link?"))
            )
              return;
            if (!publish && saved.published) return;
            void action.run(async () => {
              const result = await api<PageData>("/teacher/page", "PUT", {
                slug,
                profile,
                published: publish,
              });
              save(result);
              address(result.slug!);
              edit(result.profile!);
              report(publish ? tr("Page published") : tr("Draft saved"));
            });
          }}
        >
          <label>
            {tr("Permanent address")}
            <input
              required
              minLength={3}
              maxLength={32}
              placeholder="alex-maths"
              value={slug}
              readOnly={!!saved.slug}
              onChange={(e) => address(e.target.value.toLowerCase())}
            />
            <small>
              {slug || "your-name"}.{domain} {tr("· Locked after the first save")}
            </small>
          </label>
          <label>
            {tr("Public name")}
            <input {...field("name", 80)} />
          </label>
          <label>
            {tr("Teaching subject")}
            <input {...field("subject", 100)} />
          </label>
          <label>
            {tr("Introduction")}
            <textarea rows={5} {...field("bio", 1200)} />
          </label>
          <label>
            {tr("Lesson details")}
            <input
              placeholder={tr("Online · 60 minutes · 1,500 ₽")}
              {...field("offer", 140)}
            />
          </label>
          <label>
            {tr("Public Telegram username")}
            <input placeholder="@yourname" {...field("telegram", 33)} />
          </label>
          <details>
            <summary>{tr("Preview page")}</summary>
            <TutorCard profile={profile} />
          </details>
          <div className="actions">
            {!saved.published && (
              <button className="button" disabled={action.busy} value="draft">
                {tr("Save draft")}
              </button>
            )}
            <button
              className="button primary"
              disabled={action.busy}
              value="publish"
            >
              {saved.published ? tr("Update public page") : tr("Publish page")}
            </button>
          </div>
        </form>
      </details>
      {saved.slug && <Trials/>}
{notice && <p role="status">{notice}</p>}
      <ErrorLine message={action.error} />
    </>
  );
}
