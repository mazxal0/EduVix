import { isIP } from "node:net";
import { language } from "../../server-language";
import { NextRequest } from "next/server";

async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const target = new URL(
    "/api/" + path.map(encodeURIComponent).join("/"),
    process.env.API_URL ?? "http://127.0.0.1:8080",
  );
  target.search = request.nextUrl.search;
  const headers = new Headers();
  const lang = await language();
  headers.set("X-EduVix-Language", lang);
  const client = request.headers.get("x-eduvix-client");
  if (process.env.SITE_URL === "https://eduvix.ru" && client && isIP(client))
    headers.set("X-EduVix-Client", client);
  const sessionName =
    process.env.SITE_URL === "https://eduvix.ru"
      ? "__Host-vektor_session"
      : "vektor_session";
  const session = request.cookies.get(sessionName)?.value;
  if (session && /^[a-f0-9]{64}$/.test(session))
    headers.set("cookie", sessionName + "=" + session);
  for (const name of ["content-type","user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const origin = request.headers.get("origin");
  const originURL = origin ? URL.parse(origin) : null;
  if (
    request.method !== "GET" &&
    ((origin &&
      (originURL?.host !== request.headers.get("host") ||
        (process.env.SITE_URL === "https://eduvix.ru" &&
          originURL?.protocol !== "https:"))) ||
      (!origin &&
        ["same-site", "cross-site"].includes(
          request.headers.get("sec-fetch-site") ?? "",
        )))
  ) {
    return Response.json(
      {
        error:
          lang === "ru"
            ? "Запрос с другого сайта запрещён"
            : "Cross-site request denied",
      },
      { status: 403 },
    );
  }
  const limit = 6 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit)
    return Response.json(
      { error: lang === "ru" ? "Файл слишком большой" : "File too large" },
      { status: 413 },
    );
  try {
    let body: ArrayBuffer | undefined;
    if (request.method !== "GET" && request.body) {
      const reader = request.body.getReader(),
        chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
          await reader.cancel();
          return Response.json(
            {
              error: lang === "ru" ? "Файл слишком большой" : "File too large",
            },
            { status: 413 },
          );
        }
        chunks.push(value);
      }
      const payload = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        payload.set(chunk, offset);
        offset += chunk.length;
      }
      body = payload.buffer;
    }
    if (body && body.byteLength > limit)
      return Response.json(
        { error: lang === "ru" ? "Файл слишком большой" : "File too large" },
        { status: 413 },
      );
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      redirect: "error",
      cache: "no-store",
      body,
      signal: AbortSignal.timeout(
        path.join("/") === "teacher/generate" ? 35000 : 15000,
      ),
    });
    const responseHeaders = new Headers({ "cache-control": "no-store" });
    responseHeaders.set("x-content-type-options", "nosniff");
    const type = upstream.headers.get("content-type");
    if (type) responseHeaders.set("content-type", type);
    for (const cookie of upstream.headers.getSetCookie())
      responseHeaders.append("set-cookie", cookie);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      {
        error:
          lang === "ru"
            ? "Сервер временно недоступен"
            : "Server temporarily unavailable",
      },
      { status: 502 },
    );
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE };
