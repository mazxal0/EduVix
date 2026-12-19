import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0].toLowerCase() ?? "";
  const domain = process.env.TUTOR_DOMAIN || "eduvix.ru";
  if (!host.endsWith("." + domain)) return NextResponse.next();
  const slug = host.slice(0, -domain.length - 1);
  const path = request.nextUrl.pathname;
  if (slug === "www")
    return NextResponse.redirect(
      new URL(path + request.nextUrl.search, "https://" + domain),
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
    return NextResponse.rewrite(url);
  }
  if (path.startsWith("/api/")) {
    if (path.startsWith("/api/tutors/" + slug + "/"))
      return NextResponse.next();
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (path.startsWith("/t/")) return new NextResponse(null, { status: 404 });
  const main = new URL("https://" + domain);
  main.pathname = path;
  main.search = request.nextUrl.search;
  return NextResponse.redirect(main);
}
export const config = { matcher: ["/((?!_next/|.*\\..*).*)"] };
