import { NextRequest, NextResponse } from "next/server";

interface ProbeResponse {
  target: string;
  status: number;
  statusLabel: string;
  latencyMs: number;
  redirectTo: string | null;
  isGhostRoute: boolean;
  archiveUrl: string | null;
  archiveDate: string | null;
}

export async function GET(request: NextRequest) {
  const rawInput = request.nextUrl.searchParams.get("target")?.trim();

  if (!rawInput) {
    return NextResponse.json(
      { error: "Missing target parameter" },
      { status: 400 }
    );
  }

  let targetUrl: string;
  try {
    if (rawInput.startsWith("http://") || rawInput.startsWith("https://")) {
      const parsed = new URL(rawInput);
      if (
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname.endsWith(".local")
      ) {
        return NextResponse.json(
          { error: "Private network targets are blocked" },
          { status: 400 }
        );
      }
      targetUrl = parsed.toString();
    } else {
      const normalizedPath = rawInput.startsWith("/") ? rawInput : `/${rawInput}`;
      targetUrl = `${request.nextUrl.origin}${normalizedPath}`;
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid URL or route format" },
      { status: 400 }
    );
  }

  const start = Date.now();
  let status = 502;
  let redirectTo: string | null = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(targetUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });

    clearTimeout(timer);
    status = res.status;
    redirectTo = res.headers.get("location");
  } catch {
    status = 504;
  }

  const latencyMs = Date.now() - start;

  let statusLabel = "UNKNOWN ANOMALY";
  if (status >= 200 && status < 300) statusLabel = "ONLINE · HEALTHY";
  else if (status >= 300 && status < 400) statusLabel = "REDIRECTED";
  else if (status === 404) statusLabel = "404 · MISSING SIGNAL";
  else if (status >= 500) statusLabel = "SERVER / TIMEOUT ERROR";

  let isGhostRoute = false;
  let archiveUrl: string | null = null;
  let archiveDate: string | null = null;

  if (status === 404) {
    try {
      const wbRes = await fetch(
        `https://archive.org/wayback/available?url=${encodeURIComponent(targetUrl)}`,
        { cache: "no-store" }
      );
      if (wbRes.ok) {
        const wbData = await wbRes.json();
        const closest = wbData?.archived_snapshots?.closest;
        if (closest?.available && closest?.url) {
          isGhostRoute = true;
          archiveUrl = closest.url;
          const ts: string = closest.timestamp || "";
          if (ts.length >= 8) {
            archiveDate = `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
          }
        }
      }
    } catch {
      // Ignore archive lookup failure if Wayback is unreachable
    }
  }

  const payload: ProbeResponse = {
    target: targetUrl,
    status,
    statusLabel,
    latencyMs,
    redirectTo,
    isGhostRoute,
    archiveUrl,
    archiveDate,
  };

  return NextResponse.json(payload);
}
