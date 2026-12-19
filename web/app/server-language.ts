import {cookies,headers} from "next/headers";
import {translator, type Language} from "./messages";
import {cache} from "react";

export const language = cache(async (): Promise<Language> => {
  const saved = (await cookies()).get("eduvix_lang")?.value;
  if (saved==="en" || saved==="ru") return saved;
  const preferred = (await headers()).get("accept-language")?.split(",")[0] ?? "";
  return /^en\b/i.test(preferred) ? "en" : "ru";
});
export async function serverText() {return translator(await language())}
