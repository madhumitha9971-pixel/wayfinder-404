import { NextRequest, NextResponse } from "next/server";

export interface AiAutopsyResult {
  source: "groq-llm" | "deterministic-engine";
  classification: string;
  typoAnalysis: string;
  rootCauseHypothesis: string;
  recommendedAction: string;
  confidenceLabel: string;
}

function buildFallbackAnalysis(
  target: string,
  status: number,
  bestCandidate: string
): AiAutopsyResult {
  const lower = target.toLowerCase();
  const hasRepeated = /(.)\1{2,}/.test(lower);
  const hasLegacy = /(old|v1|v2|archive|legacy|deprecated|missing|lost)/i.test(
    lower
  );

  let classification = `HTTP ${status} Unmapped Endpoint`;
  let typoAnalysis = "No obvious repeated-character typos detected in path.";
  let rootCauseHypothesis =
    "The requested URL slug does not match any active route in the current deployment manifest.";

  if (hasRepeated) {
    classification = "Probable URL Typo / Malformed Slug";
    typoAnalysis =
      "Detected repeated characters in the requested path segment, suggesting manual input error.";
    rootCauseHypothesis =
      "User or referring link likely introduced a spelling error in the URL slug.";
  } else if (hasLegacy) {
    classification = "Retired or Migrated Resource Path";
    typoAnalysis =
      "Path contains lifecycle tokens (e.g. old, archive, missing, v1) rather than random typos.";
    rootCauseHypothesis =
      "Resource appears to be a deprecated or test endpoint superseded by a newer active route.";
  }

  return {
    source: "deterministic-engine",
    classification,
    typoAnalysis,
    rootCauseHypothesis,
    recommendedAction: `Verify destination ${bestCandidate} or inspect Wayback archive snapshots before redirecting.`,
    confidenceLabel: "Heuristic Analysis (Add GROQ_API_KEY in Vercel for LLM)",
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
        buildFallbackAnalysis(target, status, bestCandidate)
      );
    }

    const prompt = `You are a web forensics analyst investigating a broken URL.
Target URL: ${target}
Observed HTTP Status: ${status}
Best Known Candidate Route: ${bestCandidate}
Wayback Snapshot Exists: ${archiveAvailable}

Return ONLY valid JSON with keys:
- classification (short technical error category)
- typoAnalysis (1 concise sentence on slug spelling/structure)
- rootCauseHypothesis (1-2 concise sentences clearly framed as hypothesis, not verified fact)
- recommendedAction (1 concise sentence)
- confidenceLabel (e.g. "Groq Llama-3.3 Forensics · Medium-High Confidence")`;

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
          temperature: 0.2,
          max_tokens: 260,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
      }
    );

    if (!groqRes.ok) {
      return NextResponse.json(
        buildFallbackAnalysis(target, status, bestCandidate)
      );
    }

    const groqData = await groqRes.json();
    const content = groqData?.choices?.[0]?.message?.content;
    const parsed = JSON.parse(content || "{}");

    const result: AiAutopsyResult = {
      source: "groq-llm",
      classification:
        parsed.classification || `HTTP ${status} Resource Anomaly`,
      typoAnalysis:
        parsed.typoAnalysis || "Slug structure evaluated against active routes.",
      rootCauseHypothesis:
        parsed.rootCauseHypothesis ||
        "Endpoint is unmapped or retired on the origin server.",
      recommendedAction:
        parsed.recommendedAction || `Route recovery available at ${bestCandidate}.`,
      confidenceLabel:
        parsed.confidenceLabel || "Groq AI Forensics · Evidence-Weighted",
    };

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      buildFallbackAnalysis("/unknown", 404, "/")
    );
  }
}
