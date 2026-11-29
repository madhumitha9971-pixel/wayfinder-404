import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url");

  if (!url) {
    return NextResponse.json(
      { available: false, error: "Missing url parameter" },
      { status: 400 }
    );
  }

  try {
    const apiUrl = `https://archive.org/wayback/available?url=${encodeURIComponent(url)}`;
    const res = await fetch(apiUrl, { next: { revalidate: 3600 } });

    if (!res.ok) {
      return NextResponse.json(
        { available: false, error: "Wayback lookup failed" },
        { status: 502 }
      );
    }

    const data = await res.json();
    const closest = data?.archived_snapshots?.closest;

    if (closest?.available && closest?.url) {
      return NextResponse.json({
        available: true,
        url: closest.url,
        timestamp: closest.timestamp ?? null,
      });
    }

    return NextResponse.json({ available: false, url: null, timestamp: null });
  } catch {
    return NextResponse.json(
      { available: false, error: "Unable to reach Wayback Machine" },
      { status: 500 }
    );
  }
}
