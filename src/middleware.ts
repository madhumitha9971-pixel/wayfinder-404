import { NextRequest, NextResponse } from "next/server";

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|lost-signal-demo|investigate).*)",
  ],
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/" || pathname.includes(".")) {
    return NextResponse.next();
  }

  // 1. Check active Edge cookie rule store first (instant 0ms lookup)
  const cookieRaw = request.cookies.get("wayfinder_redirects")?.value;
  if (cookieRaw) {
    try {
      const rules = JSON.parse(decodeURIComponent(cookieRaw)) as Record<
        string,
        string
      >;
      const dest = rules[pathname];
      if (dest && dest !== pathname) {
        const targetUrl = new URL(
          dest.startsWith("/") ? dest : `/${dest}`,
          request.url
        );
        const res = NextResponse.redirect(targetUrl, 308);
        res.headers.set("x-wayfinder-recovered", "edge-cookie-308");
        return res;
      }
    } catch {
      // Ignore malformed cookie
    }
  }

  // 2. Check Supabase global redirect rules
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

    if (res.ok) {
      const rows = await res.json();
      const msg = Array.isArray(rows) ? rows[0]?.message : null;
      if (typeof msg === "string" && msg.startsWith("RULE|")) {
        const destination = msg.split("|")[2]?.trim();
        if (destination && destination !== pathname) {
          const targetUrl = new URL(
            destination.startsWith("/") ? destination : `/${destination}`,
            request.url
          );
          const redirectRes = NextResponse.redirect(targetUrl, 308);
          redirectRes.headers.set("x-wayfinder-recovered", "edge-db-308");
          return redirectRes;
        }
      }
    }
  } catch {
    // Fall through to normal Next.js routing
  }

  return NextResponse.next();
}
