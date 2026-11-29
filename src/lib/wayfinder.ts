export interface RouteSuggestion {
  label: string;
  href: string;
  reason: string;
}

export interface WaybackMatch {
  timestamp: string;
  originalUrl: string;
  archiveUrl: string;
}

const KNOWN_ROUTES: { path: string; label: string; keywords: string[] }[] = [
  { path: "/", label: "Home Base", keywords: ["home", "index", "start", "main", "base"] },
  { path: "/lost-signal-demo", label: "Signal Beacon Test", keywords: ["signal", "beacon", "test", "lost"] },
];

export function suggestRoutes(rawPath: string): RouteSuggestion[] {
  const clean = rawPath.toLowerCase();
  const tokens = clean.split(/[^a-z0-9]+/).filter(Boolean);

  return KNOWN_ROUTES.map((route) => {
    let score = 0;
    for (const token of tokens) {
      if (route.path.includes(token)) score += 3;
      if (route.keywords.some((k) => k.includes(token) || token.includes(k))) score += 2;
    }
    return { route, score };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(({ route, score }) => ({
      label: route.label,
      href: route.path,
      reason: score > 0 ? "Matched keywords from your request" : "Safe return coordinate",
    }));
}

export async function lookupWaybackSnapshot(fullUrl: string): Promise<WaybackMatch | null> {
  try {
    const endpoint = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(
      fullUrl
    )}&output=json&limit=1&filter=statuscode:200&fastLatest=true`;

    const res = await fetch(endpoint, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return null;

    const data: string[][] = await res.json();
    if (!Array.isArray(data) || data.length < 2) return null;

    const header = data[0];
    const row = data[1];
    const tsIndex = header.indexOf("timestamp");
    const origIndex = header.indexOf("original");

    const timestamp = row[tsIndex >= 0 ? tsIndex : 1];
    const originalUrl = row[origIndex >= 0 ? origIndex : 2];

    if (!timestamp || !originalUrl) return null;

    return {
      timestamp,
      originalUrl,
      archiveUrl: `https://web.archive.org/web/${timestamp}/${originalUrl}`,
    };
  } catch {
    return null;
  }
}
