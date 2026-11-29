"use client";

import React, { useCallback, useEffect, useMemo, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  History,
  Loader2,
  MapPin,
  Network,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Wifi,
} from "lucide-react";
import SignalGlobe3D, { GlobeNodeInfo, NodeKey } from "./SignalGlobe3D";

interface DiscoveredCandidate {
  path: string;
  score: number;
  source: "sitemap" | "html-link" | "root-fallback";
}

interface ProbeData {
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

interface AiAutopsy {
  source: "groq-llm" | "deterministic-engine";
  classification: string;
  typoAnalysis: string;
  rootCauseHypothesis: string;
  recommendedAction: string;
  confidenceLabel: string;
}

interface AuditRecord {
  id: string;
  target: string;
  status: number;
  latencyMs: number;
  source: "LIVE HTTP" | "REALTIME PEER" | "OFFLINE QUEUED";
  timestamp: string;
  coords?: string;
}

interface FieldNote {
  id: string;
  author: string;
  message: string;
  path: string;
  createdAt: string;
  synced: boolean;
}

const OFFLINE_QUEUE_KEY = "wayfinder_offline_notes_v1";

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

export default function SignalWorldLab({
  initialTarget,
  forced404 = false,
}: {
  initialTarget: string;
  forced404?: boolean;
}) {
  const router = useRouter();
  const [inputUrl, setInputUrl] = useState(initialTarget);
  const [activeTarget, setActiveTarget] = useState(initialTarget);
  const [activeTab, setActiveTab] = useState<"autopsy" | "audit" | "vault">(
    "autopsy"
  );

  // 4-Stage Investigation State
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [investigating, setInvestigating] = useState<boolean>(true);
  const [probe, setProbe] = useState<ProbeData | null>(null);
  const [aiAutopsy, setAiAutopsy] = useState<AiAutopsy | null>(null);
  const [selectedNode, setSelectedNode] = useState<NodeKey>("target");
  const [isRecovered, setIsRecovered] = useState<boolean>(false);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  // Network, Geolocation & Audit Trail State
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [realtimePeers, setRealtimePeers] = useState<number>(1);
  const [geoCoords, setGeoCoords] = useState<string | null>(null);
  const [auditTrail, setAuditTrail] = useState<AuditRecord[]>([]);

  // Field Log State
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

  const candidates: DiscoveredCandidate[] = useMemo(() => {
    if (probe?.discoveredRoutes && probe.discoveredRoutes.length > 0) {
      return probe.discoveredRoutes;
    }
    return [{ path: "/", score: 52, source: "root-fallback" }];
  }, [probe]);

  const bestCandidate = candidates[0];

  // Monitor Browser Connectivity & Auto-Flush Offline Queue
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);

    const flushOfflineQueue = async () => {
      setIsOnline(true);
      if (!supabase) return;
      try {
        const rawQueue = localStorage.getItem(OFFLINE_QUEUE_KEY);
        if (!rawQueue) return;
        const pending: FieldNote[] = JSON.parse(rawQueue);
        if (!Array.isArray(pending) || pending.length === 0) return;

        for (const item of pending) {
          await supabase.from("lost_notes").insert([
            {
              path: item.path,
              author: item.author,
              message: item.message,
            },
          ]);
        }
        localStorage.removeItem(OFFLINE_QUEUE_KEY);
        setNotes((prev) => prev.map((n) => ({ ...n, synced: true })));
      } catch {
        // Keep queue until next reconnect
      }
    };

    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", flushOfflineQueue);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", flushOfflineQueue);
      window.removeEventListener("offline", handleOffline);
    };
  }, [supabase]);

  // Subscribe to Supabase Realtime Multi-Device Beacon Channel
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel("wayfinder-beacon-network", {
      config: { presence: { key: `node-${Math.random().toString(36).slice(2, 7)}` } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        const count = Object.keys(state).length;
        setRealtimePeers(Math.max(1, count));
      })
      .on("broadcast", { event: "signal-probe" }, ({ payload }) => {
        if (!payload?.target) return;
        setAuditTrail((prev) => [
          {
            id: `peer-${Date.now()}-${Math.random()}`,
            target: String(payload.target),
            status: Number(payload.status || 404),
            latencyMs: Number(payload.latencyMs || 0),
            source: "REALTIME PEER",
            timestamp: new Date().toISOString(),
            coords: payload.coords ? String(payload.coords) : undefined,
          },
          ...prev.slice(0, 14),
        ]);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ online_at: new Date().toISOString() });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const runLiveSequence = useCallback(
    async (targetToScan: string) => {
      setInvestigating(true);
      setIsRecovered(false);
      setStageIndex(1);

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
        // Offline or network failure
      }

      if (!resolvedProbe) {
        resolvedProbe = {
          target: targetToScan,
          origin: typeof window !== "undefined" ? window.location.origin : "",
          isInternal: !targetToScan.startsWith("http"),
          status: forced404 ? 404 : 503,
          statusText: forced404 ? "Not Found" : "Offline / Unreachable",
          latencyMs: 0,
          redirectTo: null,
          serverHeader: null,
          contentType: null,
          checkedAt: new Date().toISOString(),
          discoveredRoutes: [{ path: "/", score: 52, source: "root-fallback" }],
          archive: {
            available: false,
            url: null,
            closestDate: null,
            firstDate: null,
          },
        };
      }

      setProbe(resolvedProbe);
      setStageIndex(2);

      // Record in Evidence & Audit Trail
      const newAudit: AuditRecord = {
        id: `audit-${Date.now()}`,
        target: resolvedProbe.target,
        status: resolvedProbe.status,
        latencyMs: resolvedProbe.latencyMs,
        source:
          typeof navigator !== "undefined" && !navigator.onLine
            ? "OFFLINE QUEUED"
            : "LIVE HTTP",
        timestamp: resolvedProbe.checkedAt,
        coords: geoCoords ?? undefined,
      };
      setAuditTrail((prev) => [newAudit, ...prev.slice(0, 14)]);

      // Broadcast live signal to other connected devices via Supabase Realtime
      if (supabase) {
        supabase.channel("wayfinder-beacon-network").send({
          type: "broadcast",
          event: "signal-probe",
          payload: {
            target: resolvedProbe.target,
            status: resolvedProbe.status,
            latencyMs: resolvedProbe.latencyMs,
            coords: geoCoords,
          },
        });
      }

      setStageIndex(3);

      const topRoute = resolvedProbe.discoveredRoutes[0]?.path || "/";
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
        // Fallback handled
      }

      setStageIndex(4);
      setInvestigating(false);
    },
    [forced404, geoCoords, supabase]
  );

  useEffect(() => {
    setInputUrl(initialTarget);
    setActiveTarget(initialTarget);
    runLiveSequence(initialTarget);
  }, [initialTarget, runLiveSequence]);

  // Load persisted notes from Supabase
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
            author: String(row.author || row.name || "Investigator"),
            message: String(row.message || row.note || ""),
            path: String(row.path || pathname),
            createdAt: row.created_at
              ? new Date(String(row.created_at)).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Recorded",
            synced: true,
          }))
        );
      }
    }
    loadNotes();
    return () => {
      active = false;
    };
  }, [supabase, pathname]);

  const handleAttachGeolocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const formatted = `${pos.coords.latitude.toFixed(
          4
        )}, ${pos.coords.longitude.toFixed(4)} (±${Math.round(
          pos.coords.accuracy
        )}m)`;
        setGeoCoords(formatted);
      },
      () => {
        setGeoCoords("Permission declined by browser");
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  const statusCode = probe?.status ?? (forced404 ? 404 : 200);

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
        tag: `Discovered (${bestCandidate.score}%)`,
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
      detail: `HTTP ${statusCode} (${probe?.statusText ?? "Not Found"}) · ${
        probe?.latencyMs ?? 0
      }ms${probe?.serverHeader ? ` · Server: ${probe.serverHeader}` : ""}`,
    },
    parent: {
      title: `Parent Directory: ${parentPath}`,
      detail:
        "Ancestor directory derived from URL path segments.",
      href: parentPath,
      action: "Open Parent Route",
    },
    candidate: {
      title: `Discovered Route: ${bestCandidate.path} (${bestCandidate.score}% match)`,
      detail: `Extracted via ${bestCandidate.source} inspection on ${
        probe?.origin || "origin"
      }.`,
      href: bestCandidate.path,
      action: "Recover Destination",
    },
    redirect: {
      title: probe?.redirectTo
        ? `Redirect Location: ${probe.redirectTo}`
        : "No HTTP 3xx Redirect",
      detail: probe?.redirectTo
        ? "Origin returned a Location header."
        : "No redirect rule configured on origin server.",
      href: probe?.redirectTo ?? undefined,
      action: probe?.redirectTo ? "Follow Redirect" : undefined,
    },
    archive: {
      title: probe?.archive.available
        ? `Wayback Snapshot (${probe.archive.closestDate})`
        : "Unindexed in Wayback CDX",
      detail: probe?.archive.available
        ? `First seen: ${probe.archive.firstDate ?? probe.archive.closestDate}. Verified Internet Archive capture.`
        : "No historical snapshot exists in the Wayback Machine CDX index.",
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
      platform: "WAYFINDER — 3D Lost-World Intelligence",
      exportedAt: new Date().toISOString(),
      geolocationTelemetry: geoCoords,
      verifiedProbe: probe,
      forensicAutopsy: aiAutopsy,
      auditTrail,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wayfinder-audit-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = async () => {
    const text = `WAYFINDER AUDIT | ${activeTarget} | HTTP ${statusCode} (${
      probe?.latencyMs ?? 0
    }ms) | Best Discovered Route: ${bestCandidate.path} (${bestCandidate.score}%)`;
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

    const onlineNow = typeof navigator !== "undefined" ? navigator.onLine : true;
    const entry: FieldNote = {
      id: `note-${Date.now()}`,
      author: author.trim() || "Investigator",
      message: noteMessage.trim(),
      path: pathname,
      createdAt: "Just now",
      synced: Boolean(supabase && onlineNow),
    };

    setNotes((prev) => [entry, ...prev]);
    setNoteMessage("");

    if (!onlineNow || !supabase) {
      try {
        const existing = JSON.parse(
          localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]"
        );
        localStorage.setItem(
          OFFLINE_QUEUE_KEY,
          JSON.stringify([entry, ...existing])
        );
      } catch {
        // ignore storage quota
      }
      setSubmittingNote(false);
      return;
    }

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

    setSubmittingNote(false);
  };

  const stages = [
    {
      step: 1,
      title: "Signal detection",
      detail:
        stageIndex === 1
          ? "Probing live HTTP endpoint..."
          : `HTTP ${statusCode} · ${probe?.latencyMs ?? 0}ms`,
    },
    {
      step: 2,
      title: "Live route discovery",
      detail:
        stageIndex < 2
          ? "Waiting for origin..."
          : `Extracted ${candidates.length} route(s) via ${bestCandidate.source}`,
    },
    {
      step: 3,
      title: "Archive investigation",
      detail:
        stageIndex < 3
          ? "Querying Wayback CDX..."
          : probe?.archive.available
          ? `Verified snapshot (${probe.archive.closestDate})`
          : "No Wayback snapshot recorded",
    },
    {
      step: 4,
      title: "Evidence & recovery report",
      detail:
        stageIndex < 4
          ? "Compiling audit record..."
          : `Best match: ${bestCandidate.path} (${bestCandidate.score}%)`,
    },
  ];

  return (
    <div className="mx-auto min-h-screen max-w-6xl space-y-6 px-4 py-6 sm:px-8">
      {/* Top Telemetry & Multi-Device Network Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2430] pb-4">
        <div className="flex flex-wrap items-center gap-3">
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

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E2430] bg-[#0E121A] px-2.5 py-1 font-mono text-[11px] text-cyan-300">
            <Radio className="h-3 w-3 animate-pulse" />
            {realtimePeers} Live Node{realtimePeers > 1 ? "s" : ""}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
              isOnline
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="h-3 w-3" />
                Online
              </>
            ) : (
              <>
                <CloudOff className="h-3 w-3" />
                Offline Queue Active
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAttachGeolocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2430] bg-[#0E121A] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-cyan-500/40 hover:text-cyan-300"
          >
            <MapPin className="h-3.5 w-3.5 text-amber-400" />
            {geoCoords ? "GPS Linked" : "Attach GPS"}
          </button>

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
            Export Audit
          </button>
        </div>
      </header>

      {/* Main 3D Globe + 4-Stage Investigation Console */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <SignalGlobe3D
            nodes={globeNodes}
            selectedNode={selectedNode}
            onSelectNode={(id) => setSelectedNode(id)}
            investigating={investigating}
            isRecovered={isRecovered}
          />

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E2430] bg-[#0E121A] p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="font-mono text-xs font-semibold text-cyan-300">
                {activeEvidence.title}
              </p>
              <p className="text-xs leading-relaxed text-zinc-400">
                {activeEvidence.detail}
              </p>
            </div>

            {activeEvidence.href &&
              activeEvidence.action &&
              (activeEvidence.href.startsWith("http") ? (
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
              ))}
          </div>
        </div>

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
                {statusCode === 404
                  ? "SIGNAL LOST · HTTP 404"
                  : `HTTP ${statusCode}`}
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                {investigating ? "SCANNING..." : "VERIFIED"}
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
              {geoCoords && (
                <p className="mt-1 font-mono text-[11px] text-amber-300">
                  GPS TELEMETRY: {geoCoords}
                </p>
              )}
            </div>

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

            <ol className="space-y-3 border-t border-[#1E2430] pt-4">
              {stages.map((st) => {
                const done =
                  stageIndex > st.step || (!investigating && stageIndex === 4);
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

          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-zinc-400">
                Discovered Recovery ({bestCandidate.source})
              </span>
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

      {/* Bottom Tabbed Forensic Workspace */}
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
            URL Autopsy &amp; Discovered Routes
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("audit")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-mono text-xs transition ${
              activeTab === "audit"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            Evidence &amp; Audit Trail ({auditTrail.length})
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

        {/* TAB 1: URL AUTOPSY & REAL DISCOVERED ROUTES */}
        {activeTab === "autopsy" && (
          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                <span>FORENSIC HYPOTHESIS</span>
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
                Live Discovered Routes (Levenshtein Ranked)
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
                      <p className="font-mono text-[10px] text-zinc-500">
                        Source: {cand.source}
                      </p>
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

        {/* TAB 2: EVIDENCE & AUDIT TRAIL */}
        {activeTab === "audit" && (
          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-400">
              <span>VERIFIED TELEMETRY &amp; REALTIME PEER AUDIT LOG</span>
              <span>
                Header Fingerprint:{" "}
                {probe?.serverHeader || probe?.contentType || "Edge Network"}
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#1E2430] bg-[#080A0F]">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-[#1E2430] text-[11px] text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp (UTC)</th>
                    <th className="px-4 py-2.5">Target</th>
                    <th className="px-4 py-2.5">HTTP</th>
                    <th className="px-4 py-2.5">Latency</th>
                    <th className="px-4 py-2.5">Verification Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2430]">
                  {auditTrail.map((item) => (
                    <tr key={item.id} className="text-zinc-300">
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-zinc-500">
                        {new Date(item.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="max-w-[240px] truncate px-4 py-2.5 text-white">
                        {item.target}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={
                            item.status === 404
                              ? "text-rose-400"
                              : "text-cyan-300"
                          }
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-zinc-400">
                        {item.latencyMs}ms
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] text-cyan-300">
                          {item.source}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: ARCHIVE VAULT & OFFLINE-RESILIENT FIELD LOG */}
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
                    First observed:{" "}
                    {probe.archive.firstDate ?? probe.archive.closestDate}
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
                <span>INVESTIGATOR FIELD LOG (OFFLINE AUTO-SYNC)</span>
                <span>{supabase ? "Supabase Connected" : "Local Storage"}</span>
              </div>

              <form
                onSubmit={handleSaveNote}
                className="flex flex-col gap-2 sm:flex-row"
              >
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
                  placeholder="Log verified recovery URL or field note..."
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
                      <span>
                        {n.synced ? "Synced" : "Offline Queued"} · {n.createdAt}
                      </span>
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
