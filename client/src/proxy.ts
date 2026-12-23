import { NextResponse, type NextRequest } from "next/server";

// Runs before protected pages render. Without a login cookie the user is sent to /login,
// with the page they wanted in ?next= so they come back after logging in.
// This is only a convenience: the API checks the token itself on every request.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("token")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

// Pages that need an account.
export const config = {
  matcher: [
    "/dashboard/:path*", "/upload/:path*", "/documents/:path*", "/decks/:path*", "/quizzes/:path*", "/review/:path*",
    "/profile/:path*", "/friends/:path*", "/users/:path*", "/groups/:path*", "/challenges/:path*",
  ],
};
