import { NextRequest, NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import net from "node:net";

export interface DiscoveredCandidate {
  path: string;
  similarityIndex: number;
  source: "sitemap" | "html-link" | "root-fallback";
}

export interface SiteLinkAudit {
  path: string;
  status: number;
  latencyMs: number;
  severity: "healthy" | "redirect" | "broken";
}

export interface ArchiveSnapshot {
  timestamp: string;
  date: string;
  url: string;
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
  siteAudit: SiteLinkAudit[];
  archive: {
    available: boolean;
    url: string | null;
    closestDate: string | null;
    firstDate: string | null;
    snapshots: ArchiveSnapshot[];
  };
}

function isRestrictedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, "");

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fe80:")) return true; // Link-local
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // Unique local
    return false;
  }

  return true;
}

async function assertSafePublicHost(hostname: string): Promise<boolean> {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return false;
  }

  if (net.isIP(lower)) {
    return !isRestrictedIp(lower);
  }

  try {
    const records = await lookup(lower, { all: true });
    if (!records || records.length === 0) return false;
    return records.every((rec) => !isRestrictedIp(rec.address));
  } catch {
    return false;
  }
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

function computeLexicalIndex(missingPath: string, candidatePath: string): number {
  const cleanMissing = missingPath.toLowerCase().replace(/^\/+|\/+$/g, "");
  const cleanCand = candidatePath.toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!cleanCand) return 50;
  if (cleanMissing === cleanCand) return 98;

  const maxLen = Math.max(cleanMissing.length, cleanCand.length, 1);
  const dist = levenshteinDistance(cleanMissing, cleanCand);
  const editRatio = Math.max(0, 1 - dist / maxLen);

  const missingTokens = cleanMissing.split(/[-_/]+/).filter(Boolean);
  const candTokens = cleanCand.split(/[-_/]+/).filter(Boolean);
  const shared = missingTokens.filter((t) => candTokens.includes(t)).length;
  const tokenRatio =
    missingTokens.length > 0 ? shared / missingTokens.length : 0;

  const weighted = Math.round((editRatio * 0.65 + tokenRatio * 0.35) * 100);
  return Math.min(95, Math.max(35, weighted));
}

async function discoverAndAuditOrigin(
  origin: string,
  missingPath: string
): Promise<{
  candidates: DiscoveredCandidate[];
  siteAudit: SiteLinkAudit[];
}> {
  const found = new Map<string, "sitemap" | "html-link">();

  try {
    const smRes = await fetch(`${origin}/sitemap.xml`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (smRes.ok) {
      const xml = await smRes.text();
      const locMatches = xml.match(/<loc>(.*?)<\/loc>/gi) || [];
      for (const tag of locMatches.slice(0, 25)) {
        const rawLoc = tag.replace(/<\/?loc>/gi, "").trim();
        try {
          const u = new URL(rawLoc);
          if (u.pathname && u.pathname !== missingPath) {
            found.set(u.pathname, "sitemap");
          }
        } catch {
          // ignore malformed loc
        }
      }
    }
  } catch {
    // sitemap unavailable
  }

  try {
    const homeRes = await fetch(origin, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (homeRes.ok) {
      const html = await homeRes.text();
      const hrefMatches = html.match(/href=["'](\/[^"'#?]+)["']/gi) || [];
      for (const attr of hrefMatches.slice(0, 35)) {
        const match = attr.match(/href=["'](\/[^"'#?]+)["']/i);
        const path = match?.[1];
        if (
          path &&
          !path.startsWith("/_next") &&
          !path.startsWith("/api") &&
          path !== missingPath &&
          !found.has(path)
        ) {
          found.set(path, "html-link");
        }
      }
    }
  } catch {
    // homepage HTML skipped
  }

  const candidates: DiscoveredCandidate[] = [];
  found.forEach((source, path) => {
    candidates.push({
      path,
      similarityIndex: computeLexicalIndex(missingPath, path),
      source,
    });
  });

  if (!found.has("/")) {
    candidates.push({
      path: "/",
      similarityIndex: computeLexicalIndex(missingPath, "/"),
      source: "root-fallback",
    });
  }

  candidates.sort((a, b) => b.similarityIndex - a.similarityIndex);

  // Bounded concurrent health scan on up to 5 discovered internal routes
  const pathsToAudit = Array.from(
    new Set([missingPath, ...candidates.slice(0, 4).map((c) => c.path)])
  ).slice(0, 5);

  const siteAudit: SiteLinkAudit[] = await Promise.all(
    pathsToAudit.map(async (p) => {
      const t0 = Date.now();
      try {
        const res = await fetch(`${origin}${p}`, {
          method: "GET",
          redirect: "manual",
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        });
        const latencyMs = Date.now() - t0;
        const severity: SiteLinkAudit["severity"] =
          res.status >= 400
            ? "broken"
            : res.status >= 300
            ? "redirect"
            : "healthy";
        return { path: p, status: res.status, latencyMs, severity };
      } catch {
        return {
          path: p,
          status: 504,
          latencyMs: Date.now() - t0,
          severity: "broken",
        };
      }
    })
  );

  return {
    candidates: candidates.slice(0, 6),
    siteAudit,
  };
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
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return NextResponse.json(
          { error: "Only HTTP/HTTPS protocols are permitted" },
          { status: 400 }
        );
      }

      isInternal = parsed.origin === request.nextUrl.origin;
      if (!isInternal) {
        const safe = await assertSafePublicHost(parsed.hostname);
        if (!safe) {
          return NextResponse.json(
            {
              error:
                "SSRF Protection: Private, loopback, or restricted network hosts are blocked.",
            },
            { status: 403 }
          );
        }
      }

      targetUrl = parsed.toString();
      targetOrigin = parsed.origin;
      targetPathname = parsed.pathname || "/";
    } else {
      const normalized = raw.startsWith("/") ? raw : `/${raw}`;
      targetOrigin = request.nextUrl.origin;
      targetUrl = `${targetOrigin}${normalized}`;
      targetPathname = normalized;
      isInternal = true;
    }
  } catch {
    return NextResponse.json(
      { error: "Malformed URL or route path" },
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

  const [{ candidates, siteAudit }, archive] = await Promise.all([
    discoverAndAuditOrigin(targetOrigin, targetPathname),
    (async () => {
      let available = false;
      let url: string | null = null;
      let closestDate: string | null = null;
      let firstDate: string | null = null;
      const snapshots: ArchiveSnapshot[] = [];

      try {
        const cdxRes = await fetch(
          `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(
            targetUrl
          )}&output=json&limit=5&collapse=timestamp:6&fl=timestamp,original`,
          { cache: "no-store", signal: AbortSignal.timeout(4000) }
        );

        if (cdxRes.ok) {
          const rows = await cdxRes.json();
          if (Array.isArray(rows) && rows.length > 1) {
            for (const row of rows.slice(1)) {
              const ts = String(row[0] || "");
              const orig = String(row[1] || targetUrl);
              const formatted = formatCdxDate(ts);
              if (formatted) {
                snapshots.push({
                  timestamp: ts,
                  date: formatted,
                  url: `https://web.archive.org/web/${ts}/${orig}`,
                });
              }
            }
          }
        }

        if (snapshots.length > 0) {
          available = true;
          firstDate = snapshots[0].date;
          const latest = snapshots[snapshots.length - 1];
          closestDate = latest.date;
          url = latest.url;
        }
      } catch {
        // Archive unavailable
      }

      return { available, url, closestDate, firstDate, snapshots };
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
    discoveredRoutes: candidates,
    siteAudit,
    archive,
  };

  return NextResponse.json(payload);
}
