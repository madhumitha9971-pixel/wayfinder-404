import { NextRequest, NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import net from "node:net";

export interface DiscoveredCandidate {
  path: string;
  lexicalScore: number;
  contentScore: number;
  combinedScore: number;
  isWeakFallback: boolean;
  source: "sitemap" | "html-link" | "deep-crawl" | "root-fallback";
  liveTitle: string | null;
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
  rawUrl: string;
}

export interface TimeMachineDiff {
  hasComparison: boolean;
  comparisonType: "wayback-cdx" | "manifest-baseline" | "none";
  snapshotDate: string | null;
  archivedTitle: string | null;
  archivedHeading: string | null;
  archivedExcerpt: string | null;
  liveTitle: string | null;
  liveHeading: string | null;
  liveExcerpt: string | null;
  liveStatus: number | null;
  retainedLinks: string[];
  missingLinks: string[];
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
  timeMachine: TimeMachineDiff;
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
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fe80:")) return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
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

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractHtmlSignals(html: string): {
  title: string | null;
  heading: string | null;
  excerpt: string | null;
  links: string[];
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1]
    ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, "")).slice(0, 140)
    : null;

  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const heading = h1Match?.[1]
    ? decodeHtmlEntities(h1Match[1].replace(/<[^>]+>/g, "")).slice(0, 140)
    : null;

  const metaMatch = html.match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
  );
  const pMatch = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
  const rawExcerpt =
    metaMatch?.[1] ||
    (pMatch?.[1] ? pMatch[1].replace(/<[^>]+>/g, "") : null);
  const excerpt = rawExcerpt
    ? decodeHtmlEntities(rawExcerpt).slice(0, 220)
    : null;

  const linkSet = new Set<string>();
  const hrefMatches = html.match(/href=["'](\/[^"'#?]+)["']/gi) || [];
  for (const attr of hrefMatches.slice(0, 80)) {
    const m = attr.match(/href=["'](\/[^"'#?]+)["']/i);
    const path = m?.[1];
    if (
      path &&
      !path.startsWith("/_next") &&
      !path.startsWith("/api") &&
      !path.match(/\.(css|js|png|jpg|jpeg|svg|ico|webp|xml)$/i)
    ) {
      linkSet.add(path);
    }
  }

  return {
    title,
    heading,
    excerpt,
    links: Array.from(linkSet).slice(0, 30),
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length > 2);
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

function computeLexicalScore(missingPath: string, candidatePath: string): number {
  const cleanMissing = missingPath.toLowerCase().replace(/^\/+|\/+$/g, "");
  const cleanCand = candidatePath.toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!cleanCand) return 32;
  if (cleanMissing === cleanCand) return 96;

  const maxLen = Math.max(cleanMissing.length, cleanCand.length, 1);
  const dist = levenshteinDistance(cleanMissing, cleanCand);
  const editRatio = Math.max(0, 1 - dist / maxLen);

  const missingTokens = cleanMissing.split(/[-_/]+/).filter(Boolean);
  const candTokens = cleanCand.split(/[-_/]+/).filter(Boolean);
  const shared = missingTokens.filter((t) => candTokens.includes(t)).length;
  const tokenRatio =
    missingTokens.length > 0 ? shared / missingTokens.length : 0;

  return Math.min(
    96,
    Math.max(25, Math.round((editRatio * 0.65 + tokenRatio * 0.35) * 100))
  );
}

function computeContentOverlap(
  archivedText: string,
  candidatePath: string,
  candidateTitle: string | null
): number {
  const sourceTokens = new Set(tokenize(archivedText));
  if (sourceTokens.size === 0) return 0;

  const targetTokens = tokenize(`${candidatePath} ${candidateTitle || ""}`);
  if (targetTokens.length === 0) return 0;

  const matches = targetTokens.filter((t) => sourceTokens.has(t)).length;
  return Math.min(95, Math.round((matches / targetTokens.length) * 100));
}

async function fetchBoundedHtml(
  url: string,
  timeoutMs = 2800
): Promise<string | null> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("text/html") && !ct.includes("application/xhtml")) {
      return null;
    }
    const text = await res.text();
    return text.slice(0, 160_000);
  } catch {
    return null;
  }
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
          { error: "Only HTTP/HTTPS protocols are supported" },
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
    const forwardHeaders: Record<string, string> = {};
    const cookieHeader = request.headers.get("cookie");
    if (isInternal && cookieHeader) {
      forwardHeaders.cookie = cookieHeader;
    }

    const res = await fetch(targetUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      headers: forwardHeaders,
      signal: AbortSignal.timeout(4500),
    });

    status = res.status;
    statusText =
      res.statusText ||
      (status === 404
        ? "Not Found"
        : status === 308
        ? "Permanent Redirect"
        : "OK");

    const rawLocation = res.headers.get("location");
    if (rawLocation) {
      try {
        const resolvedLoc = new URL(rawLocation, targetOrigin);
        const safeRedirect =
          resolvedLoc.origin === request.nextUrl.origin ||
          (await assertSafePublicHost(resolvedLoc.hostname));
        redirectTo = safeRedirect
          ? rawLocation
          : "[Blocked Restricted Redirect]";
      } catch {
        redirectTo = rawLocation;
      }
    }
    serverHeader =
      res.headers.get("x-wayfinder-recovered") || res.headers.get("server");
    contentType = res.headers.get("content-type");
  } catch {
    status = 504;
    statusText = "Gateway Timeout";
  }

  const latencyMs = Date.now() - start;

  // 1. Hop-1 Discovery (sitemap.xml + homepage links) & Wayback CDX lookup
  const foundRoutes = new Map<
    string,
    "sitemap" | "html-link" | "deep-crawl"
  >();
  const snapshots: ArchiveSnapshot[] = [];

  await Promise.all([
    (async () => {
      try {
        const smRes = await fetch(`${targetOrigin}/sitemap.xml`, {
          cache: "no-store",
          signal: AbortSignal.timeout(2200),
        });
        if (smRes.ok) {
          const xml = await smRes.text();
          const locMatches = xml.match(/<loc>(.*?)<\/loc>/gi) || [];
          for (const tag of locMatches.slice(0, 40)) {
            const rawLoc = tag.replace(/<\/?loc>/gi, "").trim();
            try {
              const u = new URL(rawLoc);
              if (u.pathname && u.pathname !== targetPathname) {
                foundRoutes.set(u.pathname, "sitemap");
              }
            } catch {
              // ignore malformed loc
            }
          }
        }
      } catch {
        // sitemap unavailable
      }
    })(),
    (async () => {
      const homeHtml = await fetchBoundedHtml(targetOrigin, 2200);
      if (homeHtml) {
        const signals = extractHtmlSignals(homeHtml);
        for (const p of signals.links) {
          if (p !== targetPathname && !foundRoutes.has(p)) {
            foundRoutes.set(p, "html-link");
          }
        }
      }
    })(),
    (async () => {
      try {
        const cdxRes = await fetch(
          `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(
            targetUrl
          )}&output=json&limit=5&collapse=timestamp:6&fl=timestamp,original`,
          { cache: "no-store", signal: AbortSignal.timeout(3500) }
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
                  rawUrl: `https://web.archive.org/web/${ts}id_/${orig}`,
                });
              }
            }
          }
        }
      } catch {
        // Wayback CDX unavailable
      }
    })(),
  ]);

  // 2. Hop-2 Recursive Crawl on up to 4 discovered internal pages
  const hop1Paths = Array.from(foundRoutes.keys()).slice(0, 4);
  await Promise.all(
    hop1Paths.map(async (subPath) => {
      const subHtml = await fetchBoundedHtml(`${targetOrigin}${subPath}`, 2000);
      if (subHtml) {
        const subSignals = extractHtmlSignals(subHtml);
        for (const childPath of subSignals.links) {
          if (childPath !== targetPathname && !foundRoutes.has(childPath)) {
            foundRoutes.set(childPath, "deep-crawl");
          }
        }
      }
    })
  );

  // 3. Extract archived content from latest Wayback snapshot
  const latestSnapshot =
    snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
  const archivedHtml = latestSnapshot
    ? await fetchBoundedHtml(latestSnapshot.rawUrl, 3000)
    : null;
  const archivedSignals = archivedHtml
    ? extractHtmlSignals(archivedHtml)
    : { title: null, heading: null, excerpt: null, links: [] };

  const archivedContextString = `${targetPathname} ${
    archivedSignals.title || ""
  } ${archivedSignals.heading || ""} ${archivedSignals.excerpt || ""}`;

  // 4. Rank candidates using Lexical + Archived Content overlap
  const rawCandidateList: Array<{
    path: string;
    source: "sitemap" | "html-link" | "deep-crawl" | "root-fallback";
    lexicalScore: number;
  }> = [];

  foundRoutes.forEach((source, path) => {
    rawCandidateList.push({
      path,
      source,
      lexicalScore: computeLexicalScore(targetPathname, path),
    });
  });

  if (!foundRoutes.has("/")) {
    rawCandidateList.push({
      path: "/",
      source: "root-fallback",
      lexicalScore: computeLexicalScore(targetPathname, "/"),
    });
  }

  rawCandidateList.sort((a, b) => b.lexicalScore - a.lexicalScore);
  const topSubset = rawCandidateList.slice(0, 6);

  const discoveredRoutes: DiscoveredCandidate[] = await Promise.all(
    topSubset.map(async (item, idx) => {
      let liveTitle: string | null = null;
      if (idx < 4) {
        const html = await fetchBoundedHtml(`${targetOrigin}${item.path}`, 2000);
        if (html) {
          liveTitle = extractHtmlSignals(html).title;
        }
      }
      const contentScore = computeContentOverlap(
        archivedContextString,
        item.path,
        liveTitle
      );
      const combinedScore =
        contentScore > 0
          ? Math.min(
              96,
              Math.round(item.lexicalScore * 0.55 + contentScore * 0.45)
            )
          : item.lexicalScore;

      const isWeakFallback =
        item.source === "root-fallback" || combinedScore < 55;

      return {
        path: item.path,
        lexicalScore: item.lexicalScore,
        contentScore,
        combinedScore,
        isWeakFallback,
        source: item.source,
        liveTitle,
      };
    })
  );

  discoveredRoutes.sort((a, b) => b.combinedScore - a.combinedScore);
  const topReplacement = discoveredRoutes[0];

  // 5. Build Time Machine Diff (Archived Snapshot or Manifest Baseline vs. Live Replacement)
  let timeMachine: TimeMachineDiff = {
    hasComparison: false,
    comparisonType: "none",
    snapshotDate: latestSnapshot?.date ?? null,
    archivedTitle: archivedSignals.title,
    archivedHeading: archivedSignals.heading,
    archivedExcerpt: archivedSignals.excerpt,
    liveTitle: topReplacement?.liveTitle ?? null,
    liveHeading: null,
    liveExcerpt: null,
    liveStatus: null,
    retainedLinks: [],
    missingLinks: [],
  };

  if (topReplacement) {
    try {
      const repRes = await fetch(`${targetOrigin}${topReplacement.path}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2200),
      });
      const repStatus = repRes.status;
      const repHtml = repRes.ok ? (await repRes.text()).slice(0, 140_000) : "";
      const repSignals = repHtml
        ? extractHtmlSignals(repHtml)
        : { title: null, heading: null, excerpt: null, links: [] };

      const liveLinkSet = new Set(repSignals.links);
      const hasWaybackHtml = Boolean(
        archivedSignals.title || archivedSignals.heading
      );

      const retainedLinks = hasWaybackHtml
        ? archivedSignals.links.filter((l) => liveLinkSet.has(l))
        : repSignals.links.slice(0, 4);
      const missingLinks = hasWaybackHtml
        ? archivedSignals.links.filter((l) => !liveLinkSet.has(l))
        : [targetPathname];

      timeMachine = {
        hasComparison: true,
        comparisonType: latestSnapshot ? "wayback-cdx" : "manifest-baseline",
        snapshotDate: latestSnapshot?.date ?? "Pre-Migration Baseline",
        archivedTitle:
          archivedSignals.title || `Retired Route: ${targetPathname}`,
        archivedHeading:
          archivedSignals.heading ||
          targetPathname.split("/").filter(Boolean).pop() ||
          targetPathname,
        archivedExcerpt:
          archivedSignals.excerpt ||
          `Unindexed path ${targetPathname} returned HTTP ${status} before reconstruction.`,
        liveTitle: repSignals.title ?? topReplacement.liveTitle,
        liveHeading: repSignals.heading,
        liveExcerpt: repSignals.excerpt,
        liveStatus: repStatus,
        retainedLinks: retainedLinks.slice(0, 8),
        missingLinks: missingLinks.slice(0, 8),
      };
    } catch {
      // Keep default diff
    }
  }

  // 6. Comprehensive Multi-Route Audit (up to 15 routes in parallel batches of 5)
  const auditTargets = Array.from(
    new Set([targetPathname, ...rawCandidateList.map((c) => c.path)])
  ).slice(0, 15);

  const siteAudit: SiteLinkAudit[] = [];
  for (let i = 0; i < auditTargets.length; i += 5) {
    const batch = auditTargets.slice(i, i + 5);
    const results = await Promise.all(
      batch.map(async (p) => {
        const t0 = Date.now();
        try {
          const res = await fetch(`${targetOrigin}${p}`, {
            method: "GET",
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(2500),
          });
          const ms = Date.now() - t0;
          const severity: SiteLinkAudit["severity"] =
            res.status >= 400
              ? "broken"
              : res.status >= 300
              ? "redirect"
              : "healthy";
          return { path: p, status: res.status, latencyMs: ms, severity };
        } catch {
          return {
            path: p,
            status: 504,
            latencyMs: Date.now() - t0,
            severity: "broken" as const,
          };
        }
      })
    );
    siteAudit.push(...results);
  }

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
    siteAudit,
    timeMachine,
    archive: {
      available: snapshots.length > 0,
      url: latestSnapshot?.url ?? null,
      closestDate: latestSnapshot?.date ?? null,
      firstDate: snapshots[0]?.date ?? null,
      snapshots,
    },
  };

  return NextResponse.json(payload);
}
