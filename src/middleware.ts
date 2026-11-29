import { NextRequest, NextResponse } from "next/server";

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|lost-signal-demo|investigate).*)",
  ],
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/" || pathname.includes(".")) {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.next();
  }

  try {
    const queryUrl = `${supabaseUrl}/rest/v1/lost_notes?author=eq.WAYFINDER_REDIRECT_ENGINE&path=eq.${encodeURIComponent(
      pathname
    )}&select=message&order=created_at.desc&limit=1`;

    const res = await fetch(queryUrl, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(1200),
    });

    if (!res.ok) {
      return NextResponse.next();
    }

    const rows = await res.json();
    const msg = Array.isArray(rows) ? rows[0]?.message : null;

    if (typeof msg === "string" && msg.startsWith("RULE|")) {
      const parts = msg.split("|");
      const destination = parts[2]?.trim();
      if (destination && destination !== pathname) {
        const targetUrl = destination.startsWith("http")
          ? new URL(destination)
          : new URL(
              destination.startsWith("/") ? destination : `/${destination}`,
              request.url
            );
        const response = NextResponse.redirect(targetUrl, 308);
        response.headers.set("x-wayfinder-recovered", "edge-308");
        return response;
      }
    }
  } catch {
    // Fall through to standard Next.js routing / 404 handler
  }

  return NextResponse.next();
}
