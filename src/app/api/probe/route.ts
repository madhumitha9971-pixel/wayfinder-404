import { NextRequest, NextResponse } from "next/server";

export interface DiscoveredCandidate {
  path: string;
  score: number;
  source: "sitemap" | "html-link" | "root-fallback";
}

export interface ProbePayload {
  target: string;
  origin: string;
  isInternal: boolean;
  status: number;
  statusText: string;
  latencyMs: number;
  redirectTo: string | null;
  serverHeader: string | null;
  contentType: string | null;
  checkedAt: string;
  discoveredRoutes: DiscoveredCandidate[];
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

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function scoreRouteSimilarity(missingPath: string, candidatePath: string): number {
  const cleanMissing = missingPath.toLowerCase().replace(/^\/+|\/+$/g, "");
  const cleanCand = candidatePath.toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!cleanCand) return 52;
  if (cleanMissing === cleanCand) return 99;

  const maxLen = Math.max(cleanMissing.length, cleanCand.length, 1);
  const dist = levenshteinDistance(cleanMissing, cleanCand);
  const editSimilarity = Math.max(0, 1 - dist / maxLen);

  const missingTokens = cleanMissing.split(/[-_/]+/).filter(Boolean);
  const candTokens = cleanCand.split(/[-_/]+/).filter(Boolean);
  const sharedTokens = missingTokens.filter((t) => candTokens.includes(t)).length;
  const tokenBoost =
    missingTokens.length > 0 ? (sharedTokens / missingTokens.length) * 0.35 : 0;

  const rawScore = Math.round((editSimilarity * 0.65 + tokenBoost) * 100);
  return Math.min(96, Math.max(38, rawScore));
}

async function discoverLiveRoutes(
  origin: string,
  missingPath: string
): Promise<DiscoveredCandidate[]> {
  const found = new Map<string, "sitemap" | "html-link">();

  // 1. Attempt sitemap.xml discovery on target origin
  try {
    const smRes = await fetch(`${origin}/sitemap.xml`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (smRes.ok) {
      const xml = await smRes.text();
      const locMatches = xml.match(/<loc>(.*?)<\/loc>/gi) || [];
      for (const tag of locMatches.slice(0, 30)) {
        const urlStr = tag.replace(/<\/?loc>/gi, "").trim();
        try {
          const parsed = new URL(urlStr);
          if (parsed.pathname && parsed.pathname !== missingPath) {
            found.set(parsed.pathname, "sitemap");
          }
        } catch {
          // skip invalid loc
        }
      }
    }
  } catch {
    // Sitemap not available
  }

  // 2. Extract real <a href="..."> paths from target origin homepage
  try {
    const homeRes = await fetch(origin, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (homeRes.ok) {
      const html = await homeRes.text();
      const hrefMatches = html.match(/href=["'](\/[^"'#?]+)["']/gi) || [];
      for (const attr of hrefMatches.slice(0, 40)) {
        const pathMatch = attr.match(/href=["'](\/[^"'#?]+)["']/i);
        const extracted = pathMatch?.[1];
        if (
          extracted &&
          !extracted.startsWith("/_next") &&
          !extracted.startsWith("/api") &&
          extracted !== missingPath &&
          !found.has(extracted)
        ) {
          found.set(extracted, "html-link");
        }
      }
    }
  } catch {
    // Homepage HTML extraction skipped
  }

  const candidates: DiscoveredCandidate[] = [];
  found.forEach((source, path) => {
    candidates.push({
      path,
      score: scoreRouteSimilarity(missingPath, path),
      source,
    });
  });

  if (!found.has("/")) {
    candidates.push({
      path: "/",
      score: scoreRouteSimilarity(missingPath, "/"),
      source: "root-fallback",
    });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 5);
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
  let targetOrigin: string;
  let targetPathname: string;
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
      targetOrigin = parsed.origin;
      targetPathname = parsed.pathname || "/";
      isInternal = parsed.origin === request.nextUrl.origin;
    } else {
      const normalized = raw.startsWith("/") ? raw : `/${raw}`;
      targetOrigin = request.nextUrl.origin;
      targetUrl = `${targetOrigin}${normalized}`;
      targetPathname = normalized;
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
  let serverHeader: string | null = null;
  let contentType: string | null = null;

  try {
    const res = await fetch(targetUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    status = res.status;
    statusText = res.statusText || (status === 404 ? "Not Found" : "OK");
    redirectTo = res.headers.get("location");
    serverHeader = res.headers.get("server");
    contentType = res.headers.get("content-type");
  } catch {
    status = 504;
    statusText = "Gateway Timeout";
  }

  const latencyMs = Date.now() - start;

  // Run route discovery & Wayback CDX check concurrently
  const [discoveredRoutes, archive] = await Promise.all([
    discoverLiveRoutes(targetOrigin, targetPathname),
    (async () => {
      let available = false;
      let url: string | null = null;
      let closestDate: string | null = null;
      let firstDate: string | null = null;

      try {
        const availRes = await fetch(
          `https://archive.org/wayback/available?url=${encodeURIComponent(
            targetUrl
          )}`,
          { cache: "no-store", signal: AbortSignal.timeout(3500) }
        );
        if (availRes.ok) {
          const availJson = await availRes.json();
          const closest = availJson?.archived_snapshots?.closest;
          if (closest?.available && closest?.url) {
            available = true;
            url = closest.url;
            closestDate = formatCdxDate(closest.timestamp);
          }
        }

        if (available) {
          const cdxRes = await fetch(
            `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(
              targetUrl
            )}&output=json&limit=1&fl=timestamp`,
            { cache: "no-store", signal: AbortSignal.timeout(3500) }
          );
          if (cdxRes.ok) {
            const cdxRows = await cdxRes.json();
            if (Array.isArray(cdxRows) && cdxRows.length > 1 && cdxRows[1]?.[0]) {
              firstDate = formatCdxDate(String(cdxRows[1][0]));
            }
          }
        }
      } catch {
        // Wayback unavailable
      }

      return { available, url, closestDate, firstDate };
    })(),
  ]);

  const payload: ProbePayload = {
    target: targetUrl,
    origin: targetOrigin,
    isInternal,
    status,
    statusText,
    latencyMs,
    redirectTo,
    serverHeader,
    contentType,
    checkedAt: new Date().toISOString(),
    discoveredRoutes,
    archive,
  };

  return NextResponse.json(payload);
}
