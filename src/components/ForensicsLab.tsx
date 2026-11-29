"use client";

import React, { useEffect, useMemo, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  GitBranch,
  History,
  Network,
  RotateCcw,
  Send,
  ShieldAlert,
  Terminal,
} from "lucide-react";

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

interface CandidateRoute {
  path: string;
  title: string;
  score: number;
  rationale: string;
}

interface DnaNode {
  id: "target" | "parent" | "candidate" | "redirect" | "archive";
  label: string;
  sublabel: string;
  role: string;
  x: number;
  y: number;
  tone: "amber" | "blue" | "emerald" | "muted";
  evidence: string;
  actionLabel?: string;
  actionHref?: string;
}

interface InvestigatorNote {
  id: string;
  author: string;
  message: string;
  target: string;
  createdAt: string;
}

const REGISTRY_ROUTES = [
  {
    path: "/",
    title: "Wayfinder Signal Forensics Lab (Home)",
    keywords: ["home", "index", "main", "start", "lab", "wayfinder"],
  },
  {
    path: "/lost-signal-demo",
    title: "Diagnostic 404 Calibration Probe",
    keywords: ["lost", "signal", "demo", "test", "probe", "404"],
  },
];

function extractPathname(rawTarget: string): string {
  try {
    if (rawTarget.startsWith("http://") || rawTarget.startsWith("https://")) {
      return new URL(rawTarget).pathname || "/";
    }
  } catch {
    // Fall back to string normalization
  }
  return rawTarget.startsWith("/") ? rawTarget : `/${rawTarget}`;
}

function getParentPath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length <= 1) return "/";
  return `/${parts.slice(0, -1).join("/")}`;
}

function analyzeUrlAutopsy(rawTarget: string, probe: ProbeData | null) {
  const pathname = extractPathname(rawTarget);
  const segments = pathname.split("/").filter(Boolean);
  const slug = segments[segments.length - 1] || "root";

  const hasRepeatedChars = /(.)\1{2,}/.test(pathname);
  const hasUppercase = /[A-Z]/.test(pathname);
  const hasLegacyHint = /(old|v1|v2|legacy|archive|deprecated|temp|test)/i.test(
    pathname
  );

  let classification = "Unmapped Resource Path";
  let hypothesis =
    "The requested slug does not match any active route in the application registry.";

  if (probe && probe.status >= 300 && probe.status < 400) {
    classification = "HTTP Redirect Response";
    hypothesis = `Server responded with HTTP ${probe.status} pointing to ${
      probe.redirectTo || "another location"
    }.`;
  } else if (probe && probe.status >= 200 && probe.status < 300) {
    classification = "Active Resource (HTTP 200)";
    hypothesis = "The target responded normally during live HTTP inspection.";
  } else if (hasRepeatedChars || hasUppercase) {
    classification = "Probable URL Typo or Case Mismatch";
    hypothesis =
      "Repeated characters or uppercase letters in the slug commonly indicate a manual typing error.";
  } else if (hasLegacyHint) {
    classification = "Retired or Versioned Endpoint";
    hypothesis =
      "Tokens such as 'old', 'v1', or 'deprecated' suggest the resource was replaced or archived.";
  } else if (segments.length > 2) {
    classification = "Deep Nested Path Mismatch";
    hypothesis =
      "Multi-level directory path could not be resolved; parent directory may still exist.";
  }

  const candidates: CandidateRoute[] = REGISTRY_ROUTES.map((route) => {
    const cleanSlug = slug.toLowerCase();
    let score = 42;
    const matchedKeywords = route.keywords.filter((kw) =>
      cleanSlug.includes(kw)
    );
    score += matchedKeywords.length * 18;

    const slugChars = new Set(cleanSlug.split(""));
    const targetChars = new Set(route.path.replace(/\//g, "").split(""));
    let shared = 0;
    slugChars.forEach((c) => {
      if (targetChars.has(c)) shared++;
    });
    if (targetChars.size > 0) {
      score += Math.round((shared / targetChars.size) * 20);
    }

    const boundedScore = Math.min(94, Math.max(40, score));
    const rationale =
      matchedKeywords.length > 0
        ? `Matched path tokens (${matchedKeywords.join(", ")}) against known registry route.`
        : "Structural fallback candidate based on root namespace proximity.";

    return {
      path: route.path,
      title: route.title,
      score: boundedScore,
      rationale,
    };
  }).sort((a, b) => b.score - a.score);

  return {
    pathname,
    segments,
    slug,
    classification,
    hypothesis,
    candidates,
  };
}

export default function ForensicsLab({
  initialTarget,
  forced404 = false,
}: {
  initialTarget: string;
  forced404?: boolean;
}) {
  const router = useRouter();
  const [targetInput, setTargetInput] = useState(initialTarget);
  const [activeTarget, setActiveTarget] = useState(initialTarget);
  const [activeTab, setActiveTab] = useState<"autopsy" | "dna" | "vault">(
    "autopsy"
  );

  const [loading, setLoading] = useState(true);
  const [probe, setProbe] = useState<ProbeData | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<DnaNode["id"]>("target");

  const [notes, setNotes] = useState<InvestigatorNote[]>([]);
  const [author, setAuthor] = useState("");
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setTargetInput(initialTarget);
    setActiveTarget(initialTarget);
  }, [initialTarget]);

  const supabase = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return null;
    return createClient(url, key);
  }, []);

  // Run real HTTP + Wayback probe
  useEffect(() => {
    let mounted = true;
    async function runProbe() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/probe?target=${encodeURIComponent(activeTarget)}`
        );
        const data = await res.json();
        if (mounted && !data.error) {
          setProbe({
            ...data,
            status: forced404 && data.isInternal ? 404 : data.status,
            statusText:
              forced404 && data.isInternal ? "Not Found" : data.statusText,
          });
        }
      } catch {
        if (mounted) {
          setProbe({
            target: activeTarget,
            isInternal: !activeTarget.startsWith("http"),
            status: forced404 ? 404 : 502,
            statusText: forced404 ? "Not Found" : "Probe Unreachable",
            latencyMs: 0,
            redirectTo: null,
            checkedAt: new Date().toISOString(),
            archive: {
              available: false,
              url: null,
              closestDate: null,
              firstDate: null,
            },
          });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    runProbe();
    return () => {
      mounted = false;
    };
  }, [activeTarget, forced404]);

  // Load Supabase investigator notes
  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    async function fetchNotes() {
      const { data, error } = await supabase!
        .from("lost_notes")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(8);

      if (!error && data && mounted) {
        setNotes(
          data.map((row: Record<string, unknown>, idx: number) => ({
            id: String(row.id ?? `note-${idx}`),
            author: String(row.author || row.name || "Investigator"),
            message: String(row.message || row.note || ""),
            target: String(row.path || activeTarget),
            createdAt: row.created_at
              ? new Date(String(row.created_at)).toLocaleDateString()
              : "Logged",
          }))
        );
      }
    }
    fetchNotes();
    return () => {
      mounted = false;
    };
  }, [supabase, activeTarget]);

  const autopsy = useMemo(
    () => analyzeUrlAutopsy(activeTarget, probe),
    [activeTarget, probe]
  );

  const topCandidate = autopsy.candidates[0];
  const parentPath = useMemo(
    () => getParentPath(autopsy.pathname),
    [autopsy.pathname]
  );

  // Route DNA Interactive Nodes
  const dnaNodes: DnaNode[] = useMemo(() => {
    const isMissing = (probe?.status ?? 404) === 404;
    return [
      {
        id: "target",
        label: autopsy.pathname,
        sublabel: `HTTP ${probe?.status ?? 404}`,
        role: "Investigated Target",
        x: 320,
        y: 165,
        tone: isMissing ? "amber" : "blue",
        evidence: `Direct probe returned HTTP ${probe?.status ?? 404} (${
          probe?.statusText ?? "Not Found"
        }) in ${probe?.latencyMs ?? 0}ms.`,
      },
      {
        id: "parent",
        label: parentPath,
        sublabel: "Parent Directory",
        role: "Structural Ancestor",
        x: 115,
        y: 65,
        tone: "blue",
        evidence: `Extracted parent path from ${autopsy.segments.length} URL segment(s). Often hosts index listings when child slugs are retired.`,
        actionLabel: "Open Parent Route",
        actionHref: parentPath,
      },
      {
        id: "candidate",
        label: topCandidate.path,
        sublabel: `${topCandidate.score}% Similarity`,
        role: "Recovery Candidate",
        x: 525,
        y: 65,
        tone: "emerald",
        evidence: topCandidate.rationale,
        actionLabel: "Recover Destination",
        actionHref: topCandidate.path,
      },
      {
        id: "redirect",
        label: probe?.redirectTo ? "Redirect Target" : "No Redirect Header",
        sublabel: probe?.redirectTo ? "HTTP 3xx Location" : "Direct Terminal",
        role: "Routing Chain",
        x: 115,
        y: 265,
        tone: probe?.redirectTo ? "blue" : "muted",
        evidence: probe?.redirectTo
          ? `Server emitted a Location header pointing to ${probe.redirectTo}.`
          : "No HTTP 301/302 Location header was returned by the origin server.",
        actionLabel: probe?.redirectTo ? "Follow Redirect" : undefined,
        actionHref: probe?.redirectTo ?? undefined,
      },
      {
        id: "archive",
        label: probe?.archive.available
          ? "Wayback Snapshot"
          : "No Archive Record",
        sublabel: probe?.archive.closestDate ?? "CDX Unindexed",
        role: "Historical Evidence",
        x: 525,
        y: 265,
        tone: probe?.archive.available ? "amber" : "muted",
        evidence: probe?.archive.available
          ? `Verified snapshot recorded by Internet Archive on ${probe.archive.closestDate}.`
          : "Internet Archive CDX index returned zero historical captures for this exact URL.",
        actionLabel: probe?.archive.url ? "View Snapshot" : undefined,
        actionHref: probe?.archive.url ?? undefined,
      },
    ];
  }, [autopsy, parentPath, probe, topCandidate]);

  const selectedNode =
    dnaNodes.find((n) => n.id === selectedNodeId) || dnaNodes[0];

  const handleNewInvestigation = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = targetInput.trim();
    if (!cleaned) return;
    setActiveTarget(cleaned);
    setSelectedNodeId("target");
  };

  const handleExportReport = () => {
    const report = {
      platform: "WAYFINDER — Signal Forensics Lab",
      exportedAt: new Date().toISOString(),
      target: activeTarget,
      verifiedTelemetry: probe,
      urlAutopsy: {
        classification: autopsy.classification,
        hypothesis: autopsy.hypothesis,
        candidates: autopsy.candidates,
      },
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wayfinder-evidence-${autopsy.slug || "report"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLogNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSavingNote(true);

    const entry: InvestigatorNote = {
      id: `local-${Date.now()}`,
      author: author.trim() || "Investigator",
      message: noteText.trim(),
      target: autopsy.pathname,
      createdAt: "Today",
    };

    setNotes((prev) => [entry, ...prev]);
    setNoteText("");

    if (supabase) {
      const { error } = await supabase.from("lost_notes").insert([
        {
          path: autopsy.pathname,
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

    setSavingNote(false);
  };

  const statusCode = probe?.status ?? (forced404 ? 404 : 200);

  return (
    <div className="mx-auto min-h-screen max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      {/* Top Forensics Navigation Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2430] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2430] bg-[#11141A] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-zinc-700 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Lab Home
          </button>
          <span className="font-mono text-xs font-semibold tracking-wider text-white">
            SIGNAL FORENSICS LAB
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2430] bg-[#11141A] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-blue-500/50 hover:text-blue-300"
          >
            <Download className="h-3.5 w-3.5" />
            Export Evidence
          </button>
        </div>
      </header>

      {/* Active Target Bar */}
      <section className="forensic-surface rounded-xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${
                  statusCode === 404
                    ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                    : "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30"
                }`}
              >
                HTTP {statusCode} · {probe?.statusText ?? "Not Found"}
              </span>
              <span className="font-mono text-xs text-zinc-500">
                {loading
                  ? "Running live probe..."
                  : `Latency: ${probe?.latencyMs ?? 0}ms`}
              </span>
            </div>

            <h1 className="break-all font-mono text-base font-medium text-white sm:text-lg">
              {activeTarget}
            </h1>
          </div>

          <form
            onSubmit={handleNewInvestigation}
            className="flex w-full gap-2 lg:w-auto lg:min-w-[360px]"
          >
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-[#1F2430] bg-[#0B0D10] px-3 py-2">
              <Terminal className="h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                placeholder="Inspect another path or URL..."
                className="w-full bg-transparent font-mono text-xs text-white placeholder-zinc-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-3.5 py-2 font-mono text-xs font-medium text-white transition hover:bg-blue-500"
            >
              Probe
            </button>
          </form>
        </div>

        {/* Progressive Disclosure Workspace Tabs */}
        <nav
          aria-label="Investigation views"
          className="mt-4 flex flex-wrap gap-2 border-t border-[#1F2430] pt-3"
        >
          <button
            type="button"
            onClick={() => setActiveTab("autopsy")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-xs transition ${
              activeTab === "autopsy"
                ? "bg-blue-600 text-white"
                : "text-zinc-400 hover:bg-[#161B22] hover:text-zinc-200"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            URL Autopsy &amp; Timeline
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("dna")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-xs transition ${
              activeTab === "dna"
                ? "bg-blue-600 text-white"
                : "text-zinc-400 hover:bg-[#161B22] hover:text-zinc-200"
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            Route DNA Graph
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("vault")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-xs transition ${
              activeTab === "vault"
                ? "bg-blue-600 text-white"
                : "text-zinc-400 hover:bg-[#161B22] hover:text-zinc-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Memory Vault &amp; Field Log
          </button>
        </nav>
      </section>

      {/* TAB 1: INTELLIGENT URL AUTOPSY & DISAPPEARANCE TIMELINE */}
      {activeTab === "autopsy" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Structured URL Autopsy */}
          <section className="forensic-surface space-y-5 rounded-xl p-5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#1F2430] pb-3">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Intelligent URL Autopsy
              </h2>
              <span className="font-mono text-[11px] text-zinc-500">
                VERIFIED VS. HYPOTHESIS
              </span>
            </div>

            {/* Verified Facts */}
            <div className="space-y-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-blue-400">
                Verified Telemetry
              </span>
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#1F2430] bg-[#0D1015] p-3.5 font-mono text-xs sm:grid-cols-3">
                <div>
                  <span className="text-zinc-500">STATUS</span>
                  <p className="mt-1 font-semibold text-white">
                    HTTP {statusCode}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">SEGMENTS</span>
                  <p className="mt-1 font-semibold text-white">
                    {autopsy.segments.length} ({autopsy.slug})
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">ARCHIVE RECORD</span>
                  <p className="mt-1 font-semibold text-white">
                    {probe?.archive.available ? "Indexed" : "None Found"}
                  </p>
                </div>
              </div>
            </div>

            {/* Analytical Hypothesis */}
            <div className="space-y-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-amber-400">
                Analytical Hypothesis (Non-Verified)
              </span>
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3.5 text-xs leading-relaxed">
                <p className="font-mono font-semibold text-amber-300">
                  {autopsy.classification}
                </p>
                <p className="mt-1 text-zinc-300">{autopsy.hypothesis}</p>
              </div>
            </div>

            {/* Ranked Recovery Candidates */}
            <div className="space-y-2.5">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Candidate Recovery Destinations
              </span>

              <div className="space-y-2">
                {autopsy.candidates.map((cand) => (
                  <div
                    key={cand.path}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-[#1F2430] bg-[#0D1015] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-blue-400">
                          {cand.path}
                        </span>
                        <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                          {cand.score}% similarity
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">{cand.rationale}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => router.push(cand.path)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 font-mono text-xs font-medium text-white transition hover:bg-blue-500"
                    >
                      Recover
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Right: Disappearance Timeline (Strictly Evidence-Backed) */}
          <section className="forensic-surface flex flex-col justify-between space-y-5 rounded-xl p-5 lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#1F2430] pb-3">
                <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Disappearance Timeline
                </h2>
                <Clock className="h-4 w-4 text-zinc-500" />
              </div>

              <ol className="relative ml-2 space-y-5 border-l border-[#262C3A] pl-5 text-xs">
                <li>
                  <span className="absolute -left-1.5 mt-1 h-2.5 w-2.5 rounded-full bg-zinc-600" />
                  <p className="font-mono text-[11px] text-zinc-500">
                    FIRST ARCHIVE OBSERVATION
                  </p>
                  <p className="mt-0.5 font-mono font-medium text-zinc-200">
                    {probe?.archive.firstDate ?? "No historical record in CDX"}
                  </p>
                </li>

                <li>
                  <span className="absolute -left-1.5 mt-1 h-2.5 w-2.5 rounded-full bg-blue-500" />
                  <p className="font-mono text-[11px] text-zinc-500">
                    LAST KNOWN SNAPSHOT
                  </p>
                  <p className="mt-0.5 font-mono font-medium text-zinc-200">
                    {probe?.archive.closestDate ?? "Unverified / Never archived"}
                  </p>
                </li>

                <li>
                  <span
                    className={`absolute -left-1.5 mt-1 h-2.5 w-2.5 rounded-full ${
                      statusCode === 404 ? "bg-amber-400" : "bg-emerald-400"
                    }`}
                  />
                  <p className="font-mono text-[11px] text-zinc-500">
                    LIVE PROBE OBSERVATION
                  </p>
                  <p className="mt-0.5 font-mono font-medium text-white">
                    HTTP {statusCode} ·{" "}
                    {probe?.checkedAt
                      ? new Date(probe.checkedAt).toLocaleTimeString()
                      : "Just now"}
                  </p>
                </li>
              </ol>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-[#1F2430] pt-4">
              <button
                type="button"
                onClick={() => setActiveTab("dna")}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1F2430] bg-[#0D1015] px-3 py-2 font-mono text-xs text-zinc-200 transition hover:border-blue-500/50"
              >
                <GitBranch className="h-3.5 w-3.5 text-blue-400" />
                Inspect Route DNA
              </button>
              <button
                type="button"
                onClick={() => router.back()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1F2430] bg-[#0D1015] px-3 py-2 font-mono text-xs text-zinc-400 transition hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Back
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SIGNATURE FEATURE — ROUTE DNA INTERACTIVE GRAPH */}
      {activeTab === "dna" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Interactive Graph Canvas */}
          <section className="forensic-surface rounded-xl p-4 lg:col-span-8">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Route DNA · Relationship Reconstruction
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                Tap any node to inspect evidence
              </span>
            </div>

            <div className="dot-grid overflow-hidden rounded-lg border border-[#1F2430]">
              <svg
                viewBox="0 0 640 330"
                className="h-[310px] w-full select-none"
                role="img"
                aria-label="Route DNA interactive relationship graph"
              >
                {/* Connecting Edges */}
                {dnaNodes
                  .filter((n) => n.id !== "target")
                  .map((node) => {
                    const isSelected = selectedNodeId === node.id;
                    return (
                      <line
                        key={`edge-${node.id}`}
                        x1={320}
                        y1={165}
                        x2={node.x}
                        y2={node.y}
                        stroke={isSelected ? "#3B82F6" : "#262D3D"}
                        strokeWidth={isSelected ? 2 : 1.25}
                        strokeDasharray={node.tone === "muted" ? "4 4" : undefined}
                      />
                    );
                  })}

                {/* Interactive Nodes */}
                {dnaNodes.map((node) => {
                  const isSelected = selectedNodeId === node.id;
                  const strokeColor =
                    node.tone === "amber"
                      ? "#F59E0B"
                      : node.tone === "emerald"
                      ? "#10B981"
                      : node.tone === "blue"
                      ? "#3B82F6"
                      : "#3F4756";

                  return (
                    <g
                      key={node.id}
                      onClick={() => setSelectedNodeId(node.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={node.x - 86}
                        y={node.y - 26}
                        width={172}
                        height={52}
                        rx={8}
                        fill="#11141A"
                        stroke={isSelected ? "#FFFFFF" : strokeColor}
                        strokeWidth={isSelected ? 2 : 1.25}
                      />
                      <text
                        x={node.x}
                        y={node.y - 4}
                        textAnchor="middle"
                        fill="#F4F4F5"
                        fontSize="11"
                        fontFamily="monospace"
                      >
                        {node.label.length > 22
                          ? `${node.label.slice(0, 20)}...`
                          : node.label}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + 13}
                        textAnchor="middle"
                        fill={strokeColor}
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {node.sublabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Selected Node Evidence Panel */}
          <aside className="forensic-surface flex flex-col justify-between space-y-4 rounded-xl p-5 lg:col-span-4">
            <div className="space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-wider text-blue-400">
                {selectedNode.role}
              </span>

              <h3 className="break-all font-mono text-sm font-semibold text-white">
                {selectedNode.label}
              </h3>

              <p className="text-xs leading-relaxed text-zinc-300">
                {selectedNode.evidence}
              </p>
            </div>

            {selectedNode.actionLabel && selectedNode.actionHref ? (
              selectedNode.actionHref.startsWith("http") ? (
                <a
                  href={selectedNode.actionHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 font-mono text-xs font-medium text-white transition hover:bg-blue-500"
                >
                  {selectedNode.actionLabel}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => router.push(selectedNode.actionHref!)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 font-mono text-xs font-medium text-white transition hover:bg-blue-500"
                >
                  {selectedNode.actionLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )
            ) : (
              <div className="rounded-lg border border-[#1F2430] bg-[#0D1015] p-3 font-mono text-[11px] text-zinc-500">
                Select another node in the Route DNA graph to inspect linked
                recovery paths.
              </div>
            )}
          </aside>
        </div>
      )}

      {/* TAB 3: DIGITAL MEMORY VAULT & SUPABASE FIELD LOG */}
      {activeTab === "vault" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Digital Memory Vault */}
          <section className="forensic-surface space-y-4 rounded-xl p-5 lg:col-span-5">
            <div className="border-b border-[#1F2430] pb-3">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Digital Memory Vault (Wayback CDX)
              </h2>
            </div>

            {probe?.archive.available && probe.archive.url ? (
              <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-xs">
                <div className="flex items-center gap-2 font-mono font-semibold text-amber-300">
                  <CheckCircle2 className="h-4 w-4" />
                  ARCHIVED SNAPSHOT AVAILABLE
                </div>
                <p className="text-zinc-300">
                  Closest verified capture:{" "}
                  <span className="font-mono text-white">
                    {probe.archive.closestDate}
                  </span>
                </p>
                <a
                  href={probe.archive.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
                >
                  Open Archived Snapshot
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ) : (
              <div className="space-y-2 rounded-lg border border-[#1F2430] bg-[#0D1015] p-4 text-xs">
                <div className="flex items-center gap-2 font-mono text-zinc-300">
                  <ShieldAlert className="h-4 w-4 text-zinc-500" />
                  NO HISTORICAL SNAPSHOT FOUND
                </div>
                <p className="leading-relaxed text-zinc-500">
                  The Internet Archive CDX index has no recorded capture for
                  this exact URL.
                </p>
              </div>
            )}
          </section>

          {/* Supabase Investigator Field Log */}
          <section className="forensic-surface space-y-4 rounded-xl p-5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#1F2430] pb-3">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Investigator Field Log
              </h2>
              <span className="font-mono text-[11px] text-zinc-500">
                {supabase ? "Supabase Connected" : "Local Session"}
              </span>
            </div>

            <form onSubmit={handleLogNote} className="grid gap-2.5 sm:grid-cols-12">
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Handle"
                className="rounded-lg border border-[#1F2430] bg-[#0B0D10] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 focus:border-blue-500 focus:outline-none sm:col-span-3"
              />
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Record a verified replacement URL or forensic note..."
                required
                className="rounded-lg border border-[#1F2430] bg-[#0B0D10] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 focus:border-blue-500 focus:outline-none sm:col-span-7"
              />
              <button
                type="submit"
                disabled={savingNote}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 font-mono text-xs font-medium text-white transition hover:bg-blue-500 disabled:opacity-50 sm:col-span-2"
              >
                <Send className="h-3.5 w-3.5" />
                Log
              </button>
            </form>

            <div className="space-y-2">
              {notes.length === 0 ? (
                <p className="py-4 text-center font-mono text-xs text-zinc-500">
                  No field observations logged for this sector yet.
                </p>
              ) : (
                notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[#1F2430] bg-[#0D1015] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
                      <span className="text-blue-400">@{n.author}</span>
                      <span>{n.createdAt}</span>
                    </div>
                    <p className="mt-1 text-zinc-200">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
