"use client";

import React, { useCallback, useEffect, useMemo, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  History,
  Loader2,
  Network,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
} from "lucide-react";
import SignalGlobe3D, { GlobeNodeInfo, NodeKey } from "./SignalGlobe3D";

interface ProbeData {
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

interface AiAutopsy {
  source: "groq-llm" | "deterministic-engine";
  classification: string;
  typoAnalysis: string;
  rootCauseHypothesis: string;
  recommendedAction: string;
  confidenceLabel: string;
}

interface CandidateRoute {
  path: string;
  label: string;
  score: number;
}

interface FieldNote {
  id: string;
  author: string;
  message: string;
  path: string;
  createdAt: string;
}

const KNOWN_REGISTRY = [
  {
    path: "/",
    label: "Wayfinder Intelligence Command Center",
    keywords: ["home", "index", "main", "wayfinder", "start", "root"],
  },
  {
    path: "/lost-signal-demo",
    label: "3D Signal Calibration Probe",
    keywords: ["lost", "signal", "demo", "probe", "test", "404", "archive"],
  },
];

function getPathname(raw: string): string {
  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      return new URL(raw).pathname || "/";
    }
  } catch {
    // fallback
  }
  return raw.startsWith("/") ? raw : `/${raw}`;
}

function getParentDirectory(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length <= 1) return "/";
  return `/${parts.slice(0, -1).join("/")}`;
}

function scoreCandidates(pathname: string): CandidateRoute[] {
  const lower = pathname.toLowerCase();
  return KNOWN_REGISTRY.map((entry) => {
    let score = 44;
    for (const kw of entry.keywords) {
      if (lower.includes(kw)) score += 17;
    }
    const a = new Set(lower.replace(/\//g, "").split(""));
    const b = new Set(entry.path.replace(/\//g, "").split(""));
    let shared = 0;
    a.forEach((ch) => {
      if (b.has(ch)) shared++;
    });
    if (b.size > 0) score += Math.round((shared / b.size) * 20);
    return {
      path: entry.path,
      label: entry.label,
      score: Math.min(95, Math.max(41, score)),
    };
  }).sort((x, y) => y.score - x.score);
}

export default function SignalWorldLab({
  initialTarget,
  forced404 = true,
}: {
  initialTarget: string;
  forced404?: boolean;
}) {
  const router = useRouter();
  const [inputUrl, setInputUrl] = useState(initialTarget);
  const [activeTarget, setActiveTarget] = useState(initialTarget);
  const [activeTab, setActiveTab] = useState<"autopsy" | "dna" | "vault">(
    "autopsy"
  );

  // 4-Stage Investigation State
  const [stageIndex, setStageIndex] = useState<number>(0); // 0..4
  const [investigating, setInvestigating] = useState<boolean>(true);
  const [probe, setProbe] = useState<ProbeData | null>(null);
  const [aiAutopsy, setAiAutopsy] = useState<AiAutopsy | null>(null);
  const [selectedNode, setSelectedNode] = useState<NodeKey>("target");
  const [isRecovered, setIsRecovered] = useState<boolean>(false);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  // Supabase Field Log State
  const [notes, setNotes] = useState<FieldNote[]>([]);
  const [author, setAuthor] = useState("");
  const [noteMessage, setNoteMessage] = useState("");
  const [submittingNote, setSubmittingNote] = useState(false);

  const supabase = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return null;
    return createClient(url, key);
  }, []);

  const pathname = useMemo(() => getPathname(activeTarget), [activeTarget]);
  const parentPath = useMemo(() => getParentDirectory(pathname), [pathname]);
  const candidates = useMemo(() => scoreCandidates(pathname), [pathname]);
  const bestCandidate = candidates[0];

  const runLiveSequence = useCallback(
    async (targetToScan: string) => {
      setInvestigating(true);
      setIsRecovered(false);
      setStageIndex(1); // Stage 1: Signal detection

      let resolvedProbe: ProbeData | null = null;
      try {
        const res = await fetch(
          `/api/probe?target=${encodeURIComponent(targetToScan)}`
        );
        const data = await res.json();
        if (!data.error) {
          resolvedProbe = {
            ...data,
            status: forced404 && data.isInternal ? 404 : data.status,
            statusText:
              forced404 && data.isInternal ? "Not Found" : data.statusText,
          };
        }
      } catch {
        // Fallback probe payload
      }

      if (!resolvedProbe) {
        resolvedProbe = {
          target: targetToScan,
          isInternal: !targetToScan.startsWith("http"),
          status: forced404 ? 404 : 502,
          statusText: forced404 ? "Not Found" : "Probe Timeout",
          latencyMs: 0,
          redirectTo: null,
          checkedAt: new Date().toISOString(),
          archive: {
            available: false,
            url: null,
            closestDate: null,
            firstDate: null,
          },
        };
      }

      setProbe(resolvedProbe);
      setStageIndex(2); // Stage 2: Network reconstruction

      await new Promise((r) => setTimeout(r, 260));
      setStageIndex(3); // Stage 3: Archive investigation

      // Stage 4: AI / Heuristic Recovery Report
      const scanPath = getPathname(targetToScan);
      const topRoute = scoreCandidates(scanPath)[0]?.path || "/";
      try {
        const aiRes = await fetch("/api/ai-investigate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target: targetToScan,
            status: resolvedProbe.status,
            bestCandidate: topRoute,
            archiveAvailable: resolvedProbe.archive.available,
          }),
        });
        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          setAiAutopsy(aiJson);
        }
      } catch {
        // Handled cleanly
      }

      setStageIndex(4);
      setInvestigating(false);
    },
    [forced404]
  );

  useEffect(() => {
    setInputUrl(initialTarget);
    setActiveTarget(initialTarget);
    runLiveSequence(initialTarget);
  }, [initialTarget, runLiveSequence]);

  // Load Supabase notes
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    async function loadNotes() {
      const { data, error } = await supabase!
        .from("lost_notes")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(8);

      if (!error && data && active) {
        setNotes(
          data.map((row: Record<string, unknown>, idx: number) => ({
            id: String(row.id ?? `note-${idx}`),
            author: String(row.author || row.name || "Navigator"),
            message: String(row.message || row.note || ""),
            path: String(row.path || pathname),
            createdAt: row.created_at
              ? new Date(String(row.created_at)).toLocaleDateString()
              : "Logged",
          }))
        );
      }
    }
    loadNotes();
    return () => {
      active = false;
    };
  }, [supabase, pathname]);

  const statusCode = probe?.status ?? (forced404 ? 404 : 200);

  // 3D Globe & Route DNA Nodes
  const globeNodes: GlobeNodeInfo[] = useMemo(
    () => [
      {
        id: "target",
        label: pathname,
        tag: `Target (${statusCode})`,
        status: statusCode === 404 ? "broken" : "recovered",
      },
      {
        id: "parent",
        label: parentPath,
        tag: "Parent Route",
        status: "recovered",
      },
      {
        id: "candidate",
        label: bestCandidate.path,
        tag: `Recovery (${bestCandidate.score}%)`,
        status: "recovered",
      },
      {
        id: "redirect",
        label: probe?.redirectTo || "No HTTP Redirect",
        tag: "Redirect",
        status: probe?.redirectTo ? "recovered" : "neutral",
      },
      {
        id: "archive",
        label: probe?.archive.available
          ? `Wayback (${probe.archive.closestDate})`
          : "No Archive Snapshot",
        tag: "Archive",
        status: probe?.archive.available ? "archive" : "neutral",
      },
    ],
    [pathname, statusCode, parentPath, bestCandidate, probe]
  );

  const nodeEvidenceMap: Record<
    NodeKey,
    { title: string; detail: string; href?: string; action?: string }
  > = {
    target: {
      title: `Investigated Signal: ${pathname}`,
      detail: `Origin responded with HTTP ${statusCode} (${
        probe?.statusText ?? "Not Found"
      }) in ${probe?.latencyMs ?? 0}ms.`,
    },
    parent: {
      title: `Parent Directory: ${parentPath}`,
      detail:
        "Ancestor route extracted from URL hierarchy. Navigating here restores valid directory context.",
      href: parentPath,
      action: "Open Parent Route",
    },
    candidate: {
      title: `Recommended Recovery: ${bestCandidate.path} (${bestCandidate.score}%)`,
      detail: `${bestCandidate.label}. Highest lexical and structural match in the active route registry.`,
      href: bestCandidate.path,
      action: "Recover Destination",
    },
    redirect: {
      title: probe?.redirectTo
        ? `Redirect Target: ${probe.redirectTo}`
        : "No Server Redirect Detected",
      detail: probe?.redirectTo
        ? "Origin emitted an HTTP 3xx Location header."
        : "No 301/302 redirect rule exists for this missing endpoint.",
      href: probe?.redirectTo ?? undefined,
      action: probe?.redirectTo ? "Follow Redirect" : undefined,
    },
    archive: {
      title: probe?.archive.available
        ? `Wayback Snapshot (${probe.archive.closestDate})`
        : "Unindexed in Wayback CDX",
      detail: probe?.archive.available
        ? "Verified historical snapshot located in the Internet Archive."
        : "No historical capture exists for this exact URL in the Wayback Machine.",
      href: probe?.archive.url ?? undefined,
      action: probe?.archive.url ? "Open Snapshot" : undefined,
    },
  };

  const activeEvidence = nodeEvidenceMap[selectedNode];

  const handleSubmitUrl = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputUrl.trim();
    if (!trimmed) return;
    setActiveTarget(trimmed);
    setSelectedNode("target");
    runLiveSequence(trimmed);
  };

  const handleExportJson = () => {
    const payload = {
      system: "WAYFINDER — 3D Digital Lost-World Intelligence",
      timestamp: new Date().toISOString(),
      target: activeTarget,
      verifiedTelemetry: probe,
      forensicAutopsy: aiAutopsy,
      recoveryCandidates: candidates,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wayfinder-signal-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = async () => {
    const text = `WAYFINDER REPORT | Target: ${activeTarget} | HTTP ${statusCode} | Best Match: ${bestCandidate.path} (${bestCandidate.score}%)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteMessage.trim()) return;
    setSubmittingNote(true);

    const entry: FieldNote = {
      id: `local-${Date.now()}`,
      author: author.trim() || "Navigator",
      message: noteMessage.trim(),
      path: pathname,
      createdAt: "Just now",
    };

    setNotes((prev) => [entry, ...prev]);
    setNoteMessage("");

    if (supabase) {
      const { error } = await supabase.from("lost_notes").insert([
        {
          path: pathname,
          author: entry.author,
          message: entry.message,
        },
      ]);
      if (error) {
        await supabase.from("lost_notes").insert([
          {
            name: entry.author,
            note: entry.message,
          },
        ]);
      }
    }

    setSubmittingNote(false);
  };

  const stages = [
    {
      step: 1,
      title: "Signal detection",
      detail:
        stageIndex === 1
          ? "Checking live HTTP response..."
          : `HTTP ${statusCode} (${probe?.latencyMs ?? 0}ms)`,
    },
    {
      step: 2,
      title: "Network reconstruction",
      detail:
        stageIndex < 2
          ? "Waiting for signal..."
          : `Mapped ${candidates.length} route candidates`,
    },
    {
      step: 3,
      title: "Archive investigation",
      detail:
        stageIndex < 3
          ? "Pending CDX query..."
          : probe?.archive.available
          ? `Snapshot found (${probe.archive.closestDate})`
          : "No Wayback snapshot recorded",
    },
    {
      step: 4,
      title: "Recovery report",
      detail:
        stageIndex < 4
          ? "Synthesizing findings..."
          : `Best match: ${bestCandidate.path} (${bestCandidate.score}%)`,
    },
  ];

  return (
    <div className="mx-auto min-h-screen max-w-6xl space-y-6 px-4 py-6 sm:px-8">
      {/* Minimal Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2430] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2430] bg-[#0E121A] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-cyan-500/40 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </button>
          <span className="font-mono text-xs font-semibold tracking-widest text-white">
            WAYFINDER / LIVE LAB
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2430] bg-[#0E121A] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:text-white"
          >
            <Copy className="h-3.5 w-3.5 text-cyan-400" />
            {copiedReport ? "Copied" : "Copy"}
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2430] bg-[#0E121A] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-cyan-500/40 hover:text-cyan-300"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </header>

      {/* Primary Centerpiece: 3D Digital Network Globe + Live Investigation Console */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 Columns: Interactive 3D WebGL Globe */}
        <div className="space-y-3 lg:col-span-7">
          <SignalGlobe3D
            nodes={globeNodes}
            selectedNode={selectedNode}
            onSelectNode={(id) => setSelectedNode(id)}
            investigating={investigating}
            isRecovered={isRecovered}
          />

          {/* Selected 3D Node Evidence Bar */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E2430] bg-[#0E121A] p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="font-mono text-xs font-semibold text-cyan-300">
                {activeEvidence.title}
              </p>
              <p className="text-xs leading-relaxed text-zinc-400">
                {activeEvidence.detail}
              </p>
            </div>

            {activeEvidence.href && activeEvidence.action && (
              activeEvidence.href.startsWith("http") ? (
                <a
                  href={activeEvidence.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
                >
                  {activeEvidence.action}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsRecovered(true);
                    router.push(activeEvidence.href!);
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-cyan-300"
                >
                  {activeEvidence.action}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )
            )}
          </div>
        </div>

        {/* Right 5 Columns: Signal Lost & 4-Stage Reconstruction Sequence */}
        <section className="flex flex-col justify-between space-y-5 rounded-xl border border-[#1E2430] bg-[#0E121A] p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span
                className={`rounded px-2.5 py-0.5 font-mono text-xs font-semibold ${
                  statusCode === 404
                    ? "bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30"
                    : "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30"
                }`}
              >
                {statusCode === 404 ? "SIGNAL LOST · HTTP 404" : `HTTP ${statusCode}`}
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                {investigating ? "SCANNING..." : "COMPLETE"}
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                {investigating
                  ? "Initialising route reconstruction"
                  : statusCode === 404
                  ? "Missing route traced"
                  : "Target signal verified"}
              </h1>
              <p className="mt-1 break-all font-mono text-xs text-zinc-400">
                TARGET URL: <span className="text-zinc-200">{activeTarget}</span>
              </p>
            </div>

            {/* Interactive URL Probe Input */}
            <form onSubmit={handleSubmitUrl} className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-[#1E2430] bg-[#080A0F] px-3 py-2">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <input
                  type="text"
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  placeholder="/archive/missing-resource or https://..."
                  className="w-full bg-transparent font-mono text-xs text-white placeholder-zinc-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={investigating}
                className="rounded-lg bg-cyan-400 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-cyan-300 disabled:opacity-50"
              >
                Scan
              </button>
            </form>

            {/* 4-Stage Live Sequence */}
            <ol className="space-y-3 border-t border-[#1E2430] pt-4">
              {stages.map((st) => {
                const done = stageIndex > st.step || (!investigating && stageIndex === 4);
                const current = investigating && stageIndex === st.step;
                return (
                  <li key={st.step} className="flex items-start gap-3">
                    <div className="mt-0.5">
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 text-cyan-400" />
                      ) : current ? (
                        <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                      ) : (
                        <Clock className="h-4 w-4 text-zinc-600" />
                      )}
                    </div>
                    <div>
                      <p className="font-mono text-xs font-medium text-white">
                        {st.title}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400">
                        {st.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Primary One-Click Recovery Action */}
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-zinc-400">Recommended Recovery</span>
              <span className="text-cyan-300">{bestCandidate.score}% match</span>
            </div>
            <p className="mt-1 font-mono text-sm font-semibold text-white">
              {bestCandidate.path}
            </p>
            <button
              type="button"
              onClick={() => {
                setIsRecovered(true);
                router.push(bestCandidate.path);
              }}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-cyan-300"
            >
              Recover Route Now
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Clean Tabbed Workspace (Progressive Disclosure) */}
      <section className="rounded-xl border border-[#1E2430] bg-[#0E121A] p-5">
        <div className="flex flex-wrap gap-2 border-b border-[#1E2430] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("autopsy")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-mono text-xs transition ${
              activeTab === "autopsy"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI URL Autopsy &amp; Candidates
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("dna")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-mono text-xs transition ${
              activeTab === "dna"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            Route DNA Breakdown
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("vault")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-mono text-xs transition ${
              activeTab === "vault"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Archive Vault &amp; Field Log
          </button>
        </div>

        {/* TAB 1: AI URL AUTOPSY & RECOVERY CANDIDATES */}
        {activeTab === "autopsy" && (
          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                <span>AI / FORENSIC HYPOTHESIS</span>
                <span className="text-amber-400">
                  {aiAutopsy?.confidenceLabel ?? "Analyzing..."}
                </span>
              </div>

              <div className="space-y-2.5 rounded-xl border border-[#1E2430] bg-[#080A0F] p-4 text-xs leading-relaxed">
                <p className="font-mono font-semibold text-white">
                  {aiAutopsy?.classification ?? "HTTP 404 Resource Anomaly"}
                </p>
                <p className="text-zinc-300">
                  <span className="font-mono text-zinc-500">Typo Check: </span>
                  {aiAutopsy?.typoAnalysis ?? "Inspecting slug tokens..."}
                </p>
                <p className="text-zinc-300">
                  <span className="font-mono text-zinc-500">Hypothesis: </span>
                  {aiAutopsy?.rootCauseHypothesis ??
                    "Evaluating unmapped route structure..."}
                </p>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <span className="block font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Validated Route Candidates
              </span>

              <div className="space-y-2">
                {candidates.map((cand) => (
                  <div
                    key={cand.path}
                    className="flex items-center justify-between rounded-xl border border-[#1E2430] bg-[#080A0F] p-3"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-cyan-300">
                        {cand.path}
                      </p>
                      <p className="text-[11px] text-zinc-400">{cand.label}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push(cand.path)}
                      className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs text-cyan-300 transition hover:bg-cyan-500/20"
                    >
                      {cand.score}% · Open
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ROUTE DNA NODE LIST */}
        {activeTab === "dna" && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {globeNodes.map((n) => {
              const ev = nodeEvidenceMap[n.id];
              const isSelected = selectedNode === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedNode(n.id)}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? "border-cyan-400 bg-cyan-500/10"
                      : "border-[#1E2430] bg-[#080A0F] hover:border-zinc-700"
                  }`}
                >
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {n.tag}
                    </span>
                    <p className="mt-1 break-all font-mono text-xs font-semibold text-white">
                      {n.label}
                    </p>
                  </div>
                  <p className="mt-2 line-clamp-3 text-[11px] text-zinc-400">
                    {ev.detail}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB 3: ARCHIVE MEMORY VAULT & SUPABASE FIELD LOG */}
        {activeTab === "vault" && (
          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <span className="block font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Wayback Machine CDX Status
              </span>

              {probe?.archive.available && probe.archive.url ? (
                <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs">
                  <p className="font-mono font-semibold text-amber-300">
                    VERIFIED SNAPSHOT FOUND ({probe.archive.closestDate})
                  </p>
                  <p className="text-zinc-300">
                    First observed: {probe.archive.firstDate ?? probe.archive.closestDate}
                  </p>
                  <a
                    href={probe.archive.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-950"
                  >
                    Open Archived Page
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#1E2430] bg-[#080A0F] p-4 text-xs text-zinc-400">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    No historical snapshot exists in the Internet Archive CDX
                    index for this exact URL.
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                <span>INVESTIGATOR FIELD LOG</span>
                <span>{supabase ? "Supabase Live" : "Session Storage"}</span>
              </div>

              <form onSubmit={handleSaveNote} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Callsign"
                  className="rounded-lg border border-[#1E2430] bg-[#080A0F] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 focus:outline-none sm:w-32"
                />
                <input
                  type="text"
                  value={noteMessage}
                  onChange={(e) => setNoteMessage(e.target.value)}
                  placeholder="Log working replacement URL or field note..."
                  required
                  className="flex-1 rounded-lg border border-[#1E2430] bg-[#080A0F] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingNote}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-cyan-300"
                >
                  <Send className="h-3.5 w-3.5" />
                  Post
                </button>
              </form>

              <div className="space-y-2">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[#1E2430] bg-[#080A0F] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
                      <span className="text-cyan-300">@{n.author}</span>
                      <span>{n.createdAt}</span>
                    </div>
                    <p className="mt-1 text-zinc-200">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
