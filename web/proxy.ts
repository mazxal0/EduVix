import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const headers = new Headers(request.headers);
  const scripts =
    process.env.NODE_ENV === "production"
      ? "'nonce-" + nonce + "' 'strict-dynamic'"
      : "'self' 'unsafe-inline' 'unsafe-eval'";
  const policy =
    "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; script-src " +
    scripts +
    "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'";
  headers.set("Content-Security-Policy", policy);
  headers.set("x-nonce", nonce);
  const response = route(request, headers);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}
function route(request: NextRequest, headers: Headers) {
  const host = request.headers.get("host")?.split(":")[0].toLowerCase() ?? "";
  const domain = process.env.TUTOR_DOMAIN || "eduvix.ru";
  if (!host.endsWith("." + domain)) {
    if (process.env.SITE_URL === "https://eduvix.ru" && host !== domain)
      return new NextResponse(null, { status: 404 });
    return NextResponse.next({ request: { headers } });
  }
  const slug = host.slice(0, -domain.length - 1);
  const path = request.nextUrl.pathname;
  if (slug === "www")
    return NextResponse.redirect(
      new URL("https://" + domain + path + request.nextUrl.search),
    );
  if (
    !/^[a-z][a-z0-9-]{1,30}[a-z0-9]$/.test(slug) ||
    [
      "admin",
      "api",
      "mail",
      "app",
      "cdn",
      "smtp",
      "support",
      "static",
      "auth",
    ].includes(slug)
  )
    return new NextResponse(null, { status: 404 });
  if (path === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/t/" + slug;
    return NextResponse.rewrite(url, { request: { headers } });
  }
  if (
    /^\/(?:favicon\.ico|[a-z0-9_-]+\.(?:png|svg|ico)|manifest\.webmanifest)$/i.test(
      path,
    )
  )
    return NextResponse.next({ request: { headers } });
  if (path.startsWith("/api/")) {
    if (path.startsWith("/api/tutors/" + slug + "/") && !path.includes("%"))
      return NextResponse.next({ request: { headers } });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (path.startsWith("/t/")) return new NextResponse(null, { status: 404 });
  const main = new URL("https://" + domain);
  main.pathname = path;
  main.search = request.nextUrl.search;
  return NextResponse.redirect(main);
}
export const config = { matcher: ["/((?!_next/static/|_next/image).*)"] };
