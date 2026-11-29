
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
        const sbRes = await fetch(`${supabaseUrl}/rest/v1/lost_notes`, { method: "POST", headers: { "Content-Type": "application/json", apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`,
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            path: source,
            author: "WAYFINDER_REDIRECT_ENGINE",
            message: `RULE|${source}\vert{}${destination}|308`,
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
            Authorization: `Bearer ${supabaseKey}`, }, } ); } catch { // Ignore cleanup errors } }  const response = NextResponse.json({ cleared: true, source: source \vert{}\vert{} "all" }); response.cookies.set( COOKIE_NAME, encodeURIComponent(JSON.stringify(ruleMap)), { path: "/", maxAge: Object.keys(ruleMap).length > 0 ? 60 * 60 * 24 * 7 : 0, sameSite: "lax", } ); return response; } ```  ---  ### 2. Update `src/app/api/probe/route.ts` (Redirect Chain Intelligence + Multi-Signal Confidence) Follows `301/302/307/308` redirect chains hop-by-hop, detects loops, verifies final destination `HTTP 200 OK` health, and separates `pathSimilarity` from `recoveryConfidence`.  1. Open **`src/app/api/probe/route.ts`** on **`main`**, tap **Edit**, select all and delete, paste this file, and tap **Commit changes**:  ```ts import { NextRequest, NextResponse } from "next/server"; import { lookup } from "node:dns/promises"; import net from "node:net";  export interface RedirectHop { hop: number; url: string; pathname: string; status: number; statusText: string; location: string \vert{} null; latencyMs: number; edgeHeader: string \vert{} null; }  export interface DiscoveredCandidate { path: string; pathSimilarity: number; contentOverlap: number; recoveryConfidence: number; destinationStatus: number; isDestinationHealthy: boolean; isWeakFallback: boolean; source: "sitemap" \vert{} "html-link" \vert{} "deep-crawl" \vert{} "manifest" \vert{} "root-fallback"; liveTitle: string \vert{} null; evidenceReasons: string[]; }  export interface SiteLinkAudit { path: string; status: number; latencyMs: number; severity: "healthy" \vert{} "redirect" \vert{} "broken"; }  export interface ArchiveSnapshot { timestamp: string; date: string; url: string; rawUrl: string; }  export interface TimeMachineDiff { hasComparison: boolean; comparisonType: "wayback-cdx" \vert{} "sibling-dna-baseline" \vert{} "none"; snapshotDate: string \vert{} null; archivedTitle: string \vert{} null; archivedHeading: string \vert{} null; archivedExcerpt: string \vert{} null; liveTitle: string \vert{} null; liveHeading: string \vert{} null; liveExcerpt: string \vert{} null; liveStatus: number \vert{} null; titleChanged: boolean; missingSections: string[]; renamedResources: Array<{ from: string; to: string }>; retainedLinks: string[]; missingLinks: string[]; }  export interface ProbePayload { target: string; origin: string; isInternal: boolean; status: number; statusText: string; pageClassification: \vert{} "healthy-redirect" \vert{} "broken-redirect" \vert{} "redirect-loop" \vert{} "hard-404" \vert{} "soft-404" \vert{} "active-200" \vert{} "unreachable"; latencyMs: number; totalChainLatencyMs: number; redirectTo: string \vert{} null; redirectChain: RedirectHop[]; redirectChainLength: number; hasRedirectLoop: boolean; finalDestinationUrl: string; finalDestinationPath: string; finalDestinationStatus: number; finalDestinationStatusText: string; isFinalDestinationHealthy: boolean; serverHeader: string \vert{} null; contentType: string \vert{} null; checkedAt: string; discoveredRoutes: DiscoveredCandidate[]; siteAudit: SiteLinkAudit[]; timeMachine: TimeMachineDiff; archive: { available: boolean; url: string \vert{} null; closestDate: string \vert{} null; firstDate: string \vert{} null; snapshots: ArchiveSnapshot[]; }; }  function nowMs(): number { return typeof performance !== "undefined" ? performance.now() : Date.now(); }  function roundMs(start: number): number { const diff = nowMs() - start; return Math.max(0.4, Number(diff.toFixed(1))); }  function isRestrictedIp(ip: string): boolean { const normalized = ip.toLowerCase().replace(/^::ffff:/, "");  if (net.isIPv4(normalized)) { const parts = normalized.split(".").map(Number); if (parts.length !== 4 \vert{}\vert{} parts.some((n) => Number.isNaN(n))) return true; const [a, b] = parts; if (a === 0 \vert{}\vert{} a === 10 \vert{}\vert{} a === 127) return true; if (a === 169 && b === 254) return true; if (a === 172 && b >= 16 && b <= 31) return true; if (a === 192 && b === 168) return true; if (a === 100 && b >= 64 && b <= 127) return true; if (a >= 224) return true; return false; }  if (net.isIPv6(normalized)) { if (normalized === "::1" \vert{}\vert{} normalized === "::") return true; if (normalized.startsWith("fe80:")) return true; if (normalized.startsWith("fc") \vert{}\vert{} normalized.startsWith("fd")) return true; return false; }  return true; }  async function assertSafePublicHost(hostname: string): Promise<boolean> { const lower = hostname.toLowerCase(); if ( lower === "localhost" \vert{}\vert{} lower.endsWith(".local") \vert{}\vert{} lower.endsWith(".internal") ) { return false; }  if (net.isIP(lower)) { return !isRestrictedIp(lower); }  try { const records = await lookup(lower, { all: true }); if (!records \vert{}\vert{} records.length === 0) return false; return records.every((rec) => !isRestrictedIp(rec.address)); } catch { return false; } }  function formatCdxDate(ts?: string \vert{} null): string \vert{} null { if (!ts \vert{}\vert{} ts.length < 8) return null; return `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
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

function extractHtmlSignals(
  html: string,
  baseOrigin?: string
): {
  title: string | null;
  heading: string | null;
  headingsList: string[];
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

  const headingsList: string[] = [];
  const headingMatches = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi) || [];
  for (const hTag of headingMatches.slice(0, 10)) {
    const cleaned = decodeHtmlEntities(hTag.replace(/<[^>]+>/g, "")).slice(0, 80);
    if (cleaned && !headingsList.includes(cleaned)) {
      headingsList.push(cleaned);
    }
  }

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
  const hrefMatches = html.match(/href=["']([^"'#?]+)["']/gi) || [];
  for (const attr of hrefMatches.slice(0, 100)) {
    const m = attr.match(/href=["']([^"'#?]+)["']/i);
    const rawHref = m?.[1]?.trim();
    if (!rawHref) continue;

    let path: string | null = null;
    if (rawHref.startsWith("/")) {
      path = rawHref;
    } else if (baseOrigin && rawHref.startsWith(baseOrigin)) {
      try {
        path = new URL(rawHref).pathname;
      } catch {
        path = null;
      }
    }

    if (
      path &&
      path.startsWith("/") &&
      !path.startsWith("/_next") &&
      !path.startsWith("/api") &&
      !path.match(/\.(css|js|png|jpg|jpeg|svg|ico|webp|xml|json)$/i)
    ) {
      linkSet.add(path);
    }
  }

  return {
    title,
    heading,
    headingsList,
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

function computePathSimilarity(missingPath: string, candidatePath: string): number {
  const cleanMissing = missingPath.toLowerCase().replace(/^\/+|\/+$/g, "");
  const cleanCand = candidatePath.toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!cleanCand) return 22;
  if (cleanMissing === cleanCand) return 98;

  const maxLen = Math.max(cleanMissing.length, cleanCand.length, 1);
  const dist = levenshteinDistance(cleanMissing, cleanCand);
  const editRatio = Math.max(0, 1 - dist / maxLen);

  const missingTokens = cleanMissing.split(/[-_/]+/).filter(Boolean);
  const candTokens = cleanCand.split(/[-_/]+/).filter(Boolean);
  const shared = missingTokens.filter((t) => candTokens.includes(t)).length;
  const tokenRatio =
    missingTokens.length > 0 ? shared / missingTokens.length : 0;

  return Math.min(
    97,
    Math.max(20, Math.round((editRatio * 0.65 + tokenRatio * 0.35) * 100))
  );
}

function computeContentOverlap(
  archivedText: string,
  candidatePath: string,
  candidateTitle: string | null
): number {
  const sourceTokens = new Set(tokenize(archivedText));
  if (sourceTokens.size === 0) return 0;

  const targetTokens = tokenize(`${candidatePath}${candidateTitle || ""}`);
  if (targetTokens.length === 0) return 0;

  const matches = targetTokens.filter((t) => sourceTokens.has(t)).length;
  return Math.min(95, Math.round((matches / targetTokens.length) * 100));
}

function getParentDir(p: string): string {
  const parts = p.split("/").filter(Boolean);
  if (parts.length <= 1) return "/";
  return `/${parts.slice(0, -1).join("/")}`; }  function getHttpStatusText(code: number, fallback?: string): string { if (fallback) return fallback; const map: Record<number, string> = { 200: "OK", 301: "Moved Permanently", 302: "Found", 303: "See Other", 307: "Temporary Redirect", 308: "Permanent Redirect", 404: "Not Found", 410: "Gone", 500: "Internal Server Error", 502: "Bad Gateway", 504: "Gateway Timeout", }; return map[code] \vert{}\vert{} "HTTP Response"; }  async function fetchBoundedHtml( url: string, timeoutMs = 3000 ): Promise<string \vert{} null> { try { const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs), }); if (!res.ok) return null; const ct = res.headers.get("content-type") \vert{}\vert{} ""; if (!ct.includes("text/html") && !ct.includes("application/xhtml")) { return null; } const text = await res.text(); return text.slice(0, 160_000); } catch { return null; } }  export async function GET(request: NextRequest) { const raw = request.nextUrl.searchParams.get("target")?.trim(); if (!raw) { return NextResponse.json( { error: "Missing target parameter" }, { status: 400 } ); }  const appOrigin = request.nextUrl.origin; let targetUrl: string; let targetOrigin: string; let targetPathname: string; let isInternal = false;  try { if (raw.startsWith("http://") \vert{}\vert{} raw.startsWith("https://")) { const parsed = new URL(raw); if (parsed.protocol !== "http:" && parsed.protocol !== "https:") { return NextResponse.json( { error: "Only HTTP/HTTPS protocols are supported" }, { status: 400 } ); }  isInternal = parsed.origin === appOrigin; if (!isInternal) { const safe = await assertSafePublicHost(parsed.hostname); if (!safe) { return NextResponse.json( { error: "SSRF Protection: Private, loopback, or restricted network hosts are blocked.", }, { status: 403 } ); } }  targetUrl = parsed.toString(); targetOrigin = parsed.origin; targetPathname = parsed.pathname \vert{}\vert{} "/"; } else { const normalized = raw.startsWith("/") ? raw : `/${raw}`;
      targetOrigin = appOrigin;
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

  // 1. Redirect Chain Intelligence: Follow Location headers safely up to 6 hops
  const redirectChain: RedirectHop[] = [];
  const visitedUrls = new Set<string>();
  let currentUrl = targetUrl;
  let hasRedirectLoop = false;
  let finalHtmlPreview = "";
  let firstServerHeader: string | null = null;
  let firstContentType: string | null = null;

  const cookieHeader = request.headers.get("cookie");

  for (let hop = 1; hop <= 6; hop++) {
    if (visitedUrls.has(currentUrl)) {
      hasRedirectLoop = true;
      break;
    }
    visitedUrls.add(currentUrl);

    const parsedHop = new URL(currentUrl);
    const hopIsInternal = parsedHop.origin === appOrigin;

    if (!hopIsInternal) {
      const safeHop = await assertSafePublicHost(parsedHop.hostname);
      if (!safeHop) {
        redirectChain.push({
          hop,
          url: currentUrl,
          pathname: parsedHop.pathname,
          status: 403,
          statusText: "Blocked Restricted Redirect Target",
          location: null,
          latencyMs: 0,
          edgeHeader: null,
        });
        break;
      }
    }

    const hopStart = nowMs();
    try {
      const forwardHeaders: Record<string, string> = {};
      if (hopIsInternal && cookieHeader) {
        forwardHeaders.cookie = cookieHeader;
      }

      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        headers: forwardHeaders,
        signal: AbortSignal.timeout(4500),
      });

      const hopLatency = roundMs(hopStart);
      const rawLocation = res.headers.get("location");
      const edgeHeader =
        res.headers.get("x-wayfinder-recovered") || res.headers.get("server");

      if (hop === 1) {
        firstServerHeader = edgeHeader;
        firstContentType = res.headers.get("content-type");
      }

      redirectChain.push({
        hop,
        url: currentUrl,
        pathname: parsedHop.pathname || "/",
        status: res.status,
        statusText: getHttpStatusText(res.status, res.statusText),
        location: rawLocation,
        latencyMs: hopLatency,
        edgeHeader,
      });

      if (
        rawLocation &&
        [301, 302, 303, 307, 308].includes(res.status)
      ) {
        const nextUrl = new URL(rawLocation, currentUrl).toString();
        currentUrl = nextUrl;
        continue;
      }

      if (res.status === 200) {
        finalHtmlPreview = (await res.text()).slice(0, 25_000).toLowerCase();
      }
      break;
    } catch {
      redirectChain.push({
        hop,
        url: currentUrl,
        pathname: parsedHop.pathname || "/",
        status: 504,
        statusText: "Gateway Timeout",
        location: null,
        latencyMs: roundMs(hopStart),
        edgeHeader: null,
      });
      break;
    }
  }

  const firstHop = redirectChain[0] ?? {
    hop: 1,
    url: targetUrl,
    pathname: targetPathname,
    status: 502,
    statusText: "Bad Gateway",
    location: null,
    latencyMs: 0,
    edgeHeader: null,
  };
  const lastHop = redirectChain[redirectChain.length - 1] ?? firstHop;
  const redirectChainLength = Math.max(0, redirectChain.length - 1);
  const totalChainLatencyMs = Number(
    redirectChain.reduce((acc, h) => acc + h.latencyMs, 0).toFixed(1)
  );

  const looksLikeSoft404 =
    lastHop.status === 200 &&
    lastHop.pathname !== "/lost-signal-demo" &&
    (finalHtmlPreview.includes("<title>404") ||
      finalHtmlPreview.includes("page could not be found") ||
      finalHtmlPreview.includes("error 404"));

  const isFinalDestinationHealthy =
    !hasRedirectLoop && lastHop.status >= 200 && lastHop.status < 300 && !looksLikeSoft404;

  let pageClassification: ProbePayload["pageClassification"] = "unreachable";
  if (hasRedirectLoop) {
    pageClassification = "redirect-loop";
  } else if (redirectChainLength > 0 && isFinalDestinationHealthy) {
    pageClassification = "healthy-redirect";
  } else if (redirectChainLength > 0 && !isFinalDestinationHealthy) {
    pageClassification = "broken-redirect";
  } else if (firstHop.status >= 400) {
    pageClassification = "hard-404";
  } else if (looksLikeSoft404) {
    pageClassification = "soft-404";
  } else if (firstHop.status >= 200 && firstHop.status < 300) {
    pageClassification = "active-200";
  }

  // 2. Hop-1 Discovery (sitemap.xml + homepage links) & Wayback CDX lookup
  const foundRoutes = new Map<
    string,
    "sitemap" | "html-link" | "deep-crawl" | "manifest"
  >();
  const snapshots: ArchiveSnapshot[] = [];

  await Promise.all([
    (async () => {
      try {
        const smRes = await fetch(`${targetOrigin}/sitemap.xml`, { cache: "no-store", signal: AbortSignal.timeout(3000), }); if (smRes.ok) { const xml = await smRes.text(); const locMatches = xml.match(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi) \vert{}\vert{} []; for (const tag of locMatches.slice(0, 50)) { const rawLoc = tag.replace(/<\/?loc>/gi, "").trim(); try { const u = new URL(rawLoc, targetOrigin); if (u.pathname && u.pathname !== targetPathname) { foundRoutes.set(u.pathname, "sitemap"); } } catch { // ignore malformed loc } } } } catch { // sitemap unavailable } })(), (async () => { const homeHtml = await fetchBoundedHtml(targetOrigin, 3000); if (homeHtml) { const signals = extractHtmlSignals(homeHtml, targetOrigin); for (const p of signals.links) { if (p !== targetPathname && !foundRoutes.has(p)) { foundRoutes.set(p, "html-link"); } } } })(), (async () => { try { const cdxRes = await fetch( `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(
            targetUrl
          )}&output=json&limit=5&collapse=timestamp:6&fl=timestamp,original`,
          { cache: "no-store", signal: AbortSignal.timeout(3800) }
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

  if (isInternal) {
    const internalManifest = [
      "/",
      "/lost-signal-demo",
      "/investigate",
      "/products/smart-watch",
    ];
    for (const p of internalManifest) {
      if (p !== targetPathname && !foundRoutes.has(p)) {
        foundRoutes.set(p, "manifest");
      }
    }
  }

  // 3. Hop-2 Recursive Crawl on up to 5 discovered internal pages
  const hop1Paths = Array.from(foundRoutes.keys()).slice(0, 5);
  await Promise.all(
    hop1Paths.map(async (subPath) => {
      const subHtml = await fetchBoundedHtml(`${targetOrigin}${subPath}`, 2400);
      if (subHtml) {
        const subSignals = extractHtmlSignals(subHtml, targetOrigin);
        for (const childPath of subSignals.links) {
          if (childPath !== targetPathname && !foundRoutes.has(childPath)) {
            foundRoutes.set(childPath, "deep-crawl");
          }
        }
      }
    })
  );

  // 4. Extract archived content from latest Wayback snapshot
  const latestSnapshot =
    snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
  const archivedHtml = latestSnapshot
    ? await fetchBoundedHtml(latestSnapshot.rawUrl, 3000)
    : null;
  const archivedSignals = archivedHtml
    ? extractHtmlSignals(archivedHtml, targetOrigin)
    : { title: null, heading: null, headingsList: [], excerpt: null, links: [] };

  const archivedContextString = `${targetPathname}${
    archivedSignals.title || ""
  } ${archivedSignals.heading \vert{}\vert{} ""} ${archivedSignals.excerpt || ""}`;

  // 5. Evidence-Based Route Ranking (Separate Path Similarity vs Recovery Confidence)
  const rawCandidateList: Array<{
    path: string;
    source: "sitemap" | "html-link" | "deep-crawl" | "manifest" | "root-fallback";
    pathSimilarity: number;
  }> = [];

  foundRoutes.forEach((source, path) => {
    rawCandidateList.push({
      path,
      source,
      pathSimilarity: computePathSimilarity(targetPathname, path),
    });
  });

  if (!foundRoutes.has("/")) {
    rawCandidateList.push({
      path: "/",
      source: "root-fallback",
      pathSimilarity: computePathSimilarity(targetPathname, "/"),
    });
  }

  rawCandidateList.sort((a, b) => b.pathSimilarity - a.pathSimilarity);
  const topSubset = rawCandidateList.slice(0, 6);
  const missingParent = getParentDir(targetPathname);

  const discoveredRoutes: DiscoveredCandidate[] = await Promise.all(
    topSubset.map(async (item) => {
      let liveTitle: string | null = null;
      let destinationStatus = 0;

      try {
        const candRes = await fetch(`${targetOrigin}${item.path}`, {
          method: "GET",
          redirect: "manual",
          cache: "no-store",
          signal: AbortSignal.timeout(2400),
        });
        destinationStatus = candRes.status;
        if (candRes.ok) {
          const ct = candRes.headers.get("content-type") || "";
          if (ct.includes("text/html")) {
            const html = (await candRes.text()).slice(0, 120_000);
            liveTitle = extractHtmlSignals(html, targetOrigin).title;
          }
        }
      } catch {
        destinationStatus = 504;
      }

      const isDestinationHealthy =
        destinationStatus >= 200 && destinationStatus < 300;
      const contentOverlap = computeContentOverlap(
        archivedContextString,
        item.path,
        liveTitle
      );

      const sharesParent =
        missingParent !== "/" && getParentDir(item.path) === missingParent;
      const authorityBonus =
        item.source === "sitemap"
          ? 15
          : item.source === "html-link" || item.source === "deep-crawl"
          ? 12
          : item.source === "manifest"
          ? 10
          : 0;
      const hierarchyBonus = sharesParent ? 18 : 0;
      const healthBonus = isDestinationHealthy ? 10 : 0;

      const rawConfidence = Math.round(
        item.pathSimilarity * 0.35 +
          contentOverlap * 0.22 +
          authorityBonus +
          hierarchyBonus +
          healthBonus
      );
      const recoveryConfidence = Math.min(97, Math.max(12, rawConfidence));

      const isWeakFallback =
        item.source === "root-fallback" || recoveryConfidence < 52;

      const evidenceReasons: string[] = [];
      if (item.source === "sitemap") {
        evidenceReasons.push("Verified in /sitemap.xml manifest (+15% authority)");
      } else if (item.source === "deep-crawl") {
        evidenceReasons.push("Discovered in 2-hop internal link graph (+12%)");
      } else if (item.source === "html-link") {
        evidenceReasons.push("Linked from origin homepage (+12%)");
      } else if (item.source === "manifest") {
        evidenceReasons.push("Canonical application route (+10%)");
      } else {
        evidenceReasons.push("Root fallback only (no close sibling slug)");
      }

      if (sharesParent) {
        evidenceReasons.push(`Matches parent directory "${missingParent}" (+18%)`);
      }

      evidenceReasons.push(
        isDestinationHealthy
          ? `Destination health verified: HTTP ${destinationStatus} OK (+10%)`
          : `Destination unhealthy: HTTP ${destinationStatus || "Timeout"}`
      );

      if (contentOverlap > 0) {
        evidenceReasons.push(`Title/archive keyword overlap: ${contentOverlap}%`);
      }

      return {
        path: item.path,
        pathSimilarity: item.pathSimilarity,
        contentOverlap,
        recoveryConfidence,
        destinationStatus,
        isDestinationHealthy,
        isWeakFallback,
        source: item.source,
        liveTitle,
        evidenceReasons,
      };
    })
  );

  discoveredRoutes.sort((a, b) => b.recoveryConfidence - a.recoveryConfidence);
  const topReplacement = discoveredRoutes[0];

  // 6. Build Historical Recovery Diff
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
    titleChanged: false,
    missingSections: [],
    renamedResources: [],
    retainedLinks: [],
    missingLinks: [],
  };

  if (topReplacement) {
    try {
      const repRes = await fetch(`${targetOrigin}${topReplacement.path}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2400),
      });
      const repStatus = repRes.status;
      const repHtml = repRes.ok ? (await repRes.text()).slice(0, 140_000) : "";
      const repSignals = repHtml
        ? extractHtmlSignals(repHtml, targetOrigin)
        : { title: null, heading: null, headingsList: [], excerpt: null, links: [] };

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

      const liveHeadingSet = new Set(
        repSignals.headingsList.map((h) => h.toLowerCase())
      );
      const missingSections = hasWaybackHtml
        ? archivedSignals.headingsList.filter(
            (h) => !liveHeadingSet.has(h.toLowerCase())
          )
        : [`Retired endpoint ${targetPathname}`];

      const resolvedArchivedTitle =
        archivedSignals.title || `Retired Route: ${targetPathname}`;
      const resolvedLiveTitle =
        repSignals.title ?? topReplacement.liveTitle ?? topReplacement.path;

      timeMachine = {
        hasComparison: true,
        comparisonType: latestSnapshot ? "wayback-cdx" : "sibling-dna-baseline",
        snapshotDate: latestSnapshot?.date ?? "Sibling Route DNA Baseline",
        archivedTitle: resolvedArchivedTitle,
        archivedHeading:
          archivedSignals.heading ||
          targetPathname.split("/").filter(Boolean).pop() ||
          targetPathname,
        archivedExcerpt:
          archivedSignals.excerpt ||
          `No Wayback capture exists for ${targetPathname}; compared against live route${topReplacement.path}.`,
        liveTitle: resolvedLiveTitle,
        liveHeading: repSignals.heading,
        liveExcerpt: repSignals.excerpt,
        liveStatus: repStatus,
        titleChanged: resolvedArchivedTitle !== resolvedLiveTitle,
        missingSections: missingSections.slice(0, 5),
        renamedResources:
          targetPathname !== topReplacement.path
            ? [{ from: targetPathname, to: topReplacement.path }]
            : [],
        retainedLinks: retainedLinks.slice(0, 8),
        missingLinks: missingLinks.slice(0, 8),
      };
    } catch {
      // Keep default diff
    }
  }

  // 7. Multi-Route Site Audit
  const extraProbes = isInternal ? ["/docs/legacy-api-v1"] : [];
  const auditTargets = Array.from(
    new Set([
      targetPathname,
      ...rawCandidateList.map((c) => c.path),
      ...extraProbes,
    ])
  ).slice(0, 15);

  const siteAudit: SiteLinkAudit[] = [];
  for (let i = 0; i < auditTargets.length; i += 5) {
    const batch = auditTargets.slice(i, i + 5);
    const results = await Promise.all(
      batch.map(async (p) => {
        const t0 = nowMs();
        try {
          const res = await fetch(`${targetOrigin}${p}`, {
            method: "GET",
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(2600),
          });
          const ms = roundMs(t0);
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
            latencyMs: roundMs(t0),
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
    status: firstHop.status,
    statusText: firstHop.statusText,
    pageClassification,
    latencyMs: firstHop.latencyMs,
    totalChainLatencyMs,
    redirectTo: firstHop.location,
    redirectChain,
    redirectChainLength,
    hasRedirectLoop,
    finalDestinationUrl: lastHop.url,
    finalDestinationPath: lastHop.pathname,
    finalDestinationStatus: lastHop.status,
    finalDestinationStatusText: lastHop.statusText,
    isFinalDestinationHealthy,
    serverHeader: firstServerHeader,
    contentType: firstContentType,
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
