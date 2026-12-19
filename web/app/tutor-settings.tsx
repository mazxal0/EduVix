"use client";
import { useState } from "react";
import { api } from "./model";
import { useAction, useData, ErrorLine, Loading } from "./ui";
import { TutorCard, type Tutor } from "./tutor";

type PageData = { slug?: string; profile?: Tutor; published?: boolean };

export function TutorSettings() {
  const { data, error } = useData<PageData>("/teacher/page");
  return (
    <>
      <h2>Public tutor page</h2>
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
  const url = saved.slug ? location.origin + "/t/" + saved.slug : "";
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
        {saved.published ? "Published" : "Private"} · Only the details you enter
        here can appear on this page.
      </p>
      {saved.published && (
        <div className="actions">
          <a href={url} target="_blank" rel="noopener noreferrer">
            View page ↗
          </a>
          <button
            className="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                report("Link copied");
              } catch {
                report(url);
              }
            }}
          >
            Copy link
          </button>
          <button
            className="button"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api("/teacher/page", "DELETE");
                save({ ...saved, published: false });
                report("Page hidden");
              })
            }
          >
            Unpublish
          </button>
        </div>
      )}
      <details>
        <summary>{saved.slug ? "Edit page" : "Create tutor page"}</summary>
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
              !confirm("Publish these details for anyone with the link?")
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
              report(publish ? "Page published" : "Draft saved");
            });
          }}
        >
          <label>
            Permanent address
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
              /t/{slug || "your-name"} · Locked after the first save
            </small>
          </label>
          <label>
            Public name
            <input {...field("name", 80)} />
          </label>
          <label>
            Teaching subject
            <input {...field("subject", 100)} />
          </label>
          <label>
            Introduction
            <textarea rows={5} {...field("bio", 1200)} />
          </label>
          <label>
            Lesson details
            <input
              placeholder="Online · 60 minutes · 1,500 ₽"
              {...field("offer", 140)}
            />
          </label>
          <label>
            Public Telegram username
            <input placeholder="@yourname" {...field("telegram", 33)} />
          </label>
          <details>
            <summary>Preview page</summary>
            <TutorCard profile={profile} />
          </details>
          <div className="actions">
            {!saved.published && (
              <button className="button" disabled={action.busy} value="draft">
                Save draft
              </button>
            )}
            <button
              className="button primary"
              disabled={action.busy}
              value="publish"
            >
              {saved.published ? "Update public page" : "Publish page"}
            </button>
          </div>
        </form>
      </details>
      {notice && <p role="status">{notice}</p>}
      <ErrorLine message={action.error} />
    </>
  );
}
