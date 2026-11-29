import { NextRequest, NextResponse } from "next/server";

export interface ProbePayload {
  target: string;
  isInternal: boolean;
  status: number;
  statusText: string;
  latencyMs: number;
  redirectTo: string | null;
  checkedAt: string;
  archive: {
    available: boolean;
    url: string | null;
    closestDate: string | null;
    firstDate: string | null;
  };
}

function formatCdxDate(ts?: string | null): string | null {
  if (!ts || ts.length < 8) return null;
  return `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("target")?.trim();
  if (!raw) {
    return NextResponse.json(
      { error: "Missing target parameter" },
      { status: 400 }
    );
  }

  let targetUrl: string;
  let isInternal = false;

  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      const parsed = new URL(raw);
      if (
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname.endsWith(".local")
      ) {
        return NextResponse.json(
          { error: "Local network targets are restricted" },
          { status: 400 }
        );
      }
      targetUrl = parsed.toString();
      isInternal = parsed.origin === request.nextUrl.origin;
    } else {
      const normalized = raw.startsWith("/") ? raw : `/${raw}`;
      targetUrl = `${request.nextUrl.origin}${normalized}`;
      isInternal = true;
    }
  } catch {
    return NextResponse.json(
      { error: "Malformed URL syntax" },
      { status: 400 }
    );
  }

  const start = Date.now();
  let status = 502;
  let statusText = "Bad Gateway";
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
    statusText = res.statusText || (status === 404 ? "Not Found" : "OK");
    redirectTo = res.headers.get("location");
  } catch {
    status = 504;
    statusText = "Gateway Timeout";
  }

  const latencyMs = Date.now() - start;

  // Query Wayback Machine availability + CDX earliest timestamp
  let archiveAvailable = false;
  let archiveUrl: string | null = null;
  let closestDate: string | null = null;
  let firstDate: string | null = null;

  try {
    const availRes = await fetch(
      `https://archive.org/wayback/available?url=${encodeURIComponent(targetUrl)}`,
      { cache: "no-store" }
    );
    if (availRes.ok) {
      const availJson = await availRes.json();
      const closest = availJson?.archived_snapshots?.closest;
      if (closest?.available && closest?.url) {
        archiveAvailable = true;
        archiveUrl = closest.url;
        closestDate = formatCdxDate(closest.timestamp);
      }
    }

    if (archiveAvailable) {
      const cdxRes = await fetch(
        `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(
          targetUrl
        )}&output=json&limit=1&fl=timestamp`,
        { cache: "no-store" }
      );
      if (cdxRes.ok) {
        const cdxRows = await cdxRes.json();
        if (Array.isArray(cdxRows) && cdxRows.length > 1 && cdxRows[1]?.[0]) {
          firstDate = formatCdxDate(String(cdxRows[1][0]));
        }
      }
    }
  } catch {
    // Archive lookup unavailable
  }

  const payload: ProbePayload = {
    target: targetUrl,
    isInternal,
    status,
    statusText,
    latencyMs,
    redirectTo,
    checkedAt: new Date().toISOString(),
    archive: {
      available: archiveAvailable,
      url: archiveUrl,
      closestDate,
      firstDate,
    },
  };

  return NextResponse.json(payload);
}
