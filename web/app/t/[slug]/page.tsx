import {Trials} from "../../trials";
import {serverText} from "../../server-language";
import { notFound } from "next/navigation";
import { PublicShell } from "../../public-site";
import { TutorCard, type Tutor } from "../../tutor";
import { privateMetadata } from "../../seo";

export async function generateMetadata(){const tr=await serverText();return { ...privateMetadata, title: tr("Tutor profile · EduVix") };}
export const dynamic = "force-dynamic";

export default async function TutorPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!/^[a-z][a-z0-9-]{1,30}[a-z0-9]$/.test(slug)) notFound();
  const response = await fetch(
    (process.env.API_URL ?? "http://127.0.0.1:8080") + "/api/tutors/" + slug,
    { cache: "no-store" },
  );
  if (response.status === 404) notFound();
  if (!response.ok) throw Error("Tutor page unavailable");
  const profile: Tutor = await response.json();
  return (
    <PublicShell>
      <section className="tutor-public">
        <TutorCard profile={profile} />
<Trials slug={slug}/>
      </section>
    </PublicShell>
  );
}
