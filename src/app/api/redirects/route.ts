import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "wayfinder_redirects";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const source = String(body?.source || "").trim();
    const destination = String(body?.destination || "").trim();

    if (!source.startsWith("/") || !destination.startsWith("/")) {
      return NextResponse.json(
        { error: "Source and destination must be valid internal paths." },
        { status: 400 }
      );
    }

    if (source === destination) {
      return NextResponse.json(
        { error: "Source and destination cannot be identical." },
        { status: 400 }
      );
    }

    let ruleMap: Record<string, string> = {};
    const existingRaw = request.cookies.get(COOKIE_NAME)?.value;
    if (existingRaw) {
      try {
        ruleMap = JSON.parse(decodeURIComponent(existingRaw));
      } catch {
        ruleMap = {};
      }
    }

    ruleMap[source] = destination;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    let supabaseSynced = false;

    if (supabaseUrl && supabaseKey) {
      try {
        const sbRes = await fetch(`${supabaseUrl}/rest/v1/lost_notes`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            path: source,
            author: "WAYFINDER_REDIRECT_ENGINE",
            message: `RULE|${source}|${destination}|308`,
          }),
        });
        supabaseSynced = sbRes.ok;
      } catch {
        supabaseSynced = false;
      }
    }

    const response = NextResponse.json({
      activated: true,
      source,
      destination,
      statusCode: 308,
      supabaseSynced,
    });

    response.cookies.set(
      COOKIE_NAME,
      encodeURIComponent(JSON.stringify(ruleMap)),
      {
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
        sameSite: "lax",
      }
    );

    return response;
  } catch {
    return NextResponse.json(
      { error: "Failed to activate redirect rule." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const source = request.nextUrl.searchParams.get("source")?.trim();

  let ruleMap: Record<string, string> = {};
  const existingRaw = request.cookies.get(COOKIE_NAME)?.value;
  if (existingRaw) {
    try {
      ruleMap = JSON.parse(decodeURIComponent(existingRaw));
    } catch {
      ruleMap = {};
    }
  }

  if (source) {
    delete ruleMap[source];
  } else {
    ruleMap = {};
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (supabaseUrl && supabaseKey && source) {
    try {
      await fetch(
        `${supabaseUrl}/rest/v1/lost_notes?author=eq.WAYFINDER_REDIRECT_ENGINE&path=eq.${encodeURIComponent(
          source
        )}`,
        {
          method: "DELETE",
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        }
      );
    } catch {
      // Ignore cleanup errors
    }
  }

  const response = NextResponse.json({ cleared: true, source: source || "all" });
  response.cookies.set(
    COOKIE_NAME,
    encodeURIComponent(JSON.stringify(ruleMap)),
    {
      path: "/",
      maxAge: Object.keys(ruleMap).length > 0 ? 60 * 60 * 24 * 7 : 0,
      sameSite: "lax",
    }
  );
  return response;
}
