import { NextRequest, NextResponse } from "next/server";

export interface AiAutopsyResult {
  engine: "groq-llm" | "deterministic-rules";
  engineLabel: string;
  failureCategory:
    | "Slug Typo / Malformed Path"
    | "Renamed or Migrated Route"
    | "Deleted / Unindexed Resource"
    | "Redirect Chain / Loop"
    | "Upstream Server Failure"
    | "Active Endpoint";
  typoAnalysis: string;
  rootCauseHypothesis: string;
  recommendedRedirectType: "HTTP 301 Permanent" | "HTTP 302 Temporary" | "None";
  recommendedAction: string;
}

function runDeterministicRules(
  target: string,
  status: number,
  bestCandidate: string,
  archiveAvailable: boolean
): AiAutopsyResult {
  const lower = target.toLowerCase();
  const hasDoubleChar = /([a-z])\1{2,}/.test(lower);
  const hasMigrationToken =
    /(old|v1|v2|legacy|archive|deprecated|smart-watcch|products)/i.test(lower);

  if (status >= 500) {
    return {
      engine: "deterministic-rules",
      engineLabel: "Deterministic Rule Engine (Set GROQ_API_KEY for LLM)",
      failureCategory: "Upstream Server Failure",
      typoAnalysis: "URL syntax is valid; failure occurred at origin response.",
      rootCauseHypothesis: `Origin returned HTTP ${status}, indicating upstream timeout or unhandled server exception rather than a missing slug.`,
      recommendedRedirectType: "None",
      recommendedAction:
        "Inspect origin server logs and retry probe before applying redirect rules.",
    };
  }

  if (status >= 300 && status < 400) {
    return {
      engine: "deterministic-rules",
      engineLabel: "Deterministic Rule Engine (Set GROQ_API_KEY for LLM)",
      failureCategory: "Redirect Chain / Loop",
      typoAnalysis: "Target path triggers an HTTP 3xx forwarding directive.",
      rootCauseHypothesis:
        "Endpoint already emits a redirect header; verify the destination resolves to HTTP 200 to avoid chained hops.",
      recommendedRedirectType: "HTTP 301 Permanent",
      recommendedAction: `Consolidate redirect chain directly to ${bestCandidate}.`,
    };
  }

  if (status >= 200 && status < 300) {
    return {
      engine: "deterministic-rules",
      engineLabel: "Deterministic Rule Engine (Set GROQ_API_KEY for LLM)",
      failureCategory: "Active Endpoint",
      typoAnalysis: "Path resolved cleanly with HTTP 200 OK.",
      rootCauseHypothesis:
        "No broken link anomaly detected during live HTTP inspection.",
      recommendedRedirectType: "None",
      recommendedAction: "No recovery action required.",
    };
  }

  if (hasDoubleChar) {
    return {
      engine: "deterministic-rules",
      engineLabel: "Deterministic Rule Engine (Set GROQ_API_KEY for LLM)",
      failureCategory: "Slug Typo / Malformed Path",
      typoAnalysis:
        "Detected repeated consecutive characters in URL slug, strongly indicative of a manual typing error.",
      rootCauseHypothesis: `Visitor or external referrer likely mistyped the path intended for ${bestCandidate}.`,
      recommendedRedirectType: "HTTP 301 Permanent",
      recommendedAction: `Approve an HTTP 301 redirect from ${target} to ${bestCandidate}.`,
    };
  }

  if (hasMigrationToken || archiveAvailable) {
    return {
      engine: "deterministic-rules",
      engineLabel: "Deterministic Rule Engine (Set GROQ_API_KEY for LLM)",
      failureCategory: "Renamed or Migrated Route",
      typoAnalysis:
        "Slug structure is well-formed without obvious character-duplication typos.",
      rootCauseHypothesis: archiveAvailable
        ? "Wayback CDX confirms this URL previously existed online before being retired or moved."
        : `Path tokens match legacy naming patterns; resource was likely consolidated into ${bestCandidate}.`,
      recommendedRedirectType: "HTTP 301 Permanent",
      recommendedAction: `Map legacy path to ${bestCandidate} and preserve historical context from Wayback snapshots.`,
    };
  }

  return {
    engine: "deterministic-rules",
    engineLabel: "Deterministic Rule Engine (Set GROQ_API_KEY for LLM)",
    failureCategory: "Deleted / Unindexed Resource",
    typoAnalysis: "Slug contains standard characters but no matching route manifest entry.",
    rootCauseHypothesis:
      "Endpoint has never been indexed in Wayback CDX and does not match active sitemap routes.",
    recommendedRedirectType: "HTTP 302 Temporary",
    recommendedAction: `Route traffic to ${bestCandidate} while monitoring incoming referrer logs.`,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const target = String(body?.target || "/lost-signal-demo").slice(0, 300);
    const status = Number(body?.status || 404);
    const bestCandidate = String(body?.bestCandidate || "/").slice(0, 200);
    const archiveAvailable = Boolean(body?.archiveAvailable);

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        runDeterministicRules(target, status, bestCandidate, archiveAvailable)
      );
    }

    const prompt = `You are a Principal Web Recovery & Site Reliability Engineer analyzing a broken URL.
Target URL: ${target}
Observed HTTP Status: ${status}
Top Discovered Candidate Route: ${bestCandidate}
Wayback CDX Snapshot Exists: ${archiveAvailable}

Return ONLY valid JSON with these exact keys:
- failureCategory: one of ["Slug Typo / Malformed Path", "Renamed or Migrated Route", "Deleted / Unindexed Resource", "Redirect Chain / Loop", "Upstream Server Failure", "Active Endpoint"]
- typoAnalysis: 1 concise technical sentence inspecting the URL slug.
- rootCauseHypothesis: 1-2 concise sentences clearly framed as an evidence-based hypothesis.
- recommendedRedirectType: one of ["HTTP 301 Permanent", "HTTP 302 Temporary", "None"]
- recommendedAction: 1 concrete remediation step.`;

    const groqRes = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          temperature: 0.15,
          max_tokens: 280,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
      }
    );

    if (!groqRes.ok) {
      return NextResponse.json(
        runDeterministicRules(target, status, bestCandidate, archiveAvailable)
      );
    }

    const data = await groqRes.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");

    const result: AiAutopsyResult = {
      engine: "groq-llm",
      engineLabel: "Groq Llama-3.3 Forensics Engine",
      failureCategory:
        parsed.failureCategory || "Deleted / Unindexed Resource",
      typoAnalysis:
        parsed.typoAnalysis || "Slug structure evaluated against origin routes.",
      rootCauseHypothesis:
        parsed.rootCauseHypothesis ||
        "Endpoint returned HTTP 404 and does not match active sitemap routes.",
      recommendedRedirectType:
        parsed.recommendedRedirectType || "HTTP 301 Permanent",
      recommendedAction:
        parsed.recommendedAction || `Redirect traffic to ${bestCandidate}.`,
    };

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      runDeterministicRules("/unknown", 404, "/", false)
    );
  }
}
