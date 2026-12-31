import { NextRequest, NextResponse } from "next/server";
import { adminEnabled, authorized } from "./lib/admin-auth";

export function proxy(request: NextRequest) {
  if (!adminEnabled()) {
    if (request.nextUrl.pathname === "/admin") return NextResponse.next();
    return new NextResponse("Administration is disabled.", { status: 403 });
  }
  if (!authorized(request.headers.get("authorization"))) {
    return new NextResponse("Administrator credentials required.", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Sonarium administration", charset="UTF-8"', "Cache-Control": "no-store" },
    });
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "no-store");
  return response;
}
export const config = { matcher: ["/admin/:path*", "/api/admin/:path*"] };
