import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";

function isAuthenticated(request: NextRequest): boolean {
  return Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value);
}

export function proxy(request: NextRequest) {
  if (isAuthenticated(request)) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/mode/:path*",
    "/friends/:path*",
    "/play/:path*",
    "/broadcast/:path*",
    "/watch/:path*",
    "/profile/:path*",
  ],
};
