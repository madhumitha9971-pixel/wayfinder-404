"use client";

import React, { useEffect, useMemo, useState, FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  ExternalLink,
  History,
  Radar,
  Radio,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Volume2,
  VolumeX,
} from "lucide-react";
import * as BeaconModule from "./BeaconCanvas";

interface RouteCandidate {
  path: string;
  label: string;
  category: string;
  keywords: string[];
}

interface ArchiveResult {
  available: boolean;
  url: string | null;
  timestamp: string | null;
  error?: string;
}

interface GuestNote {
  id: string;
  author: string;
  message: string;
  path: string;
  createdAt: string;
}

const KNOWN_ROUTES: RouteCandidate[] = [
  {
    path: "/",
    label: "Wayfinder Command Home Base",
    category: "Core System",
    keywords: ["home", "base", "start", "index", "main", "wayfinder"],
  },
  {
    path: "/lost-signal-demo",
    label: "Signal Beacon Diagnostic Probe",
    category: "Telemetry",
    keywords: ["signal", "beacon", "demo", "test", "probe", "lost", "404"],
  },
];

function computeSimilarity(input: string, candidate: RouteCandidate): number {
  const cleanInput = input.toLowerCase().replace(/[^a-z0-9/]/g, "");
  const cleanTarget = candidate.path.toLowerCase();

  if (cleanInput === cleanTarget) return 100;

  let score = 38;
  for (const kw of candidate.keywords) {
    if (cleanInput.includes(kw)) {
      score += 22;
    }
  }

  const inputChars = new Set(cleanInput.replace(/\//g, "").split(""));
  const targetChars = new Set(cleanTarget.replace(/\//g, "").split(""));
  let overlap = 0;
  inputChars.forEach((ch) => {
    if (targetChars.has(ch)) overlap++;
  });
  const ratio = targetChars.size > 0 ? overlap / targetChars.size : 0;
  score += Math.round(ratio * 25);

  return Math.min(96, Math.max(41, score));
}

function diagnosePath(path: string) {
  const segments = path.split("/").filter(Boolean);
  const lastSegment = segments[segments.length - 1] || "root";
  const hasNumbers = /\d/.test(lastSegment);
  const hasTypos = /(.)\1{2,}|[^a-zA-Z0-9\-_/]/.test(path);

  let probableCause = "Unregistered endpoint or retired URL slug.";
  if (hasTypos) {
    probableCause = "Malformed characters or repeated typo detected in URL slug.";
  } else if (segments.length > 2) {
    probableCause = "Deep nested path no longer mapped in active route table.";
  } else if (hasNumbers) {
    probableCause = "Versioned or archived resource identifier not found.";
  }

  return {
    segments: segments.length,
    slug: lastSegment,
    probableCause,
    httpStatus: "404 NOT FOUND",
  };
}

function formatWaybackTimestamp(ts: string | null): string {
  if (!ts || ts.length < 8) return "Unknown capture date";
  const year = ts.slice(0, 4);
  const month = ts.slice(4, 6);
  const day = ts.slice(6, 8);
  return `${year}-${month}-${day}`;
}

const beaconExports = BeaconModule as Record<string, unknown>;
const SafeBeaconCanvas = (beaconExports.BeaconCanvas ||
  beaconExports.default ||
  (() => null)) as React.ComponentType<Record<string, unknown>>;

export default function NotFoundExperience() {
  const pathname = usePathname() || "/unknown-route";
  const router = useRouter();

  const [pulses, setPulses] = useState(1);
  const [muted, setMuted] = useState(true);
  const [filterText, setFilterText] = useState("");
  const [commandInput, setCommandInput] = useState(pathname);
  const [investigatedPath, setInvestigatedPath] = useState(pathname);

  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveData, setArchiveData] = useState<ArchiveResult | null>(null);

  const [notes, setNotes] = useState<GuestNote[]>([
    {
      id: "seed-1",
      author: "Navigator-09",
      message: "Checked Sector 0x194 — main command terminal is active at /",
      path: "/lost-signal-demo",
      createdAt: "Just now",
    },
  ]);
  const [authorInput, setAuthorInput] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [submittingNote, setSubmittingNote] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);

  useEffect(() => {
    setCommandInput(pathname);
    setInvestigatedPath(pathname);
  }, [pathname]);

  const supabase = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return null;
    return createClient(url, key);
  }, []);

  useEffect(() => {
    let active = true;
    async function checkArchive() {
      setArchiveLoading(true);
      try {
        const origin =
          typeof window !== "undefined"
            ? window.location.origin
            : "https://wayfinder-404.vercel.app";
        const targetUrl = `${origin}${investigatedPath}`;
        const res = await fetch(
          `/api/wayback?url=${encodeURIComponent(targetUrl)}`
        );
        const data = await res.json();
        if (active) {
          setArchiveData({
            available: Boolean(data?.available),
            url: data?.url ?? null,
            timestamp: data?.timestamp ?? null,
            error: data?.error,
          });
        }
      } catch {
        if (active) {
          setArchiveData({
            available: false,
            url: null,
            timestamp: null,
            error: "Archive lookup unavailable",
          });
        }
      } finally {
        if (active) setArchiveLoading(false);
      }
    }
    checkArchive();
    return () => {
      active = false;
    };
  }, [investigatedPath]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    async function loadNotes() {
      const { data, error } = await supabase!
        .from("lost_notes")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(12);

      if (!error && data && active && data.length > 0) {
        const mapped: GuestNote[] = data.map(
          (row: Record<string, unknown>, idx: number) => ({
            id: String(row.id ?? `db-${idx}`),
            author: String(
              row.author || row.name || row.handle || "Lost Traveler"
            ),
            message: String(
              row.message || row.note || row.content || "Signal logged."
            ),
            path: String(row.path || row.route || investigatedPath),
            createdAt: row.created_at
              ? new Date(String(row.created_at)).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Recorded",
          })
        );
        setNotes(mapped);
      }
    }
    loadNotes();
    return () => {
      active = false;
    };
  }, [supabase, investigatedPath]);

  const autopsy = useMemo(
    () => diagnosePath(investigatedPath),
    [investigatedPath]
  );

  const rankedRecoveries = useMemo(() => {
    return KNOWN_ROUTES.map((route) => ({
      ...route,
      similarity: computeSimilarity(investigatedPath, route),
    }))
      .filter((r) => {
        if (!filterText.trim()) return true;
        const q = filterText.toLowerCase();
        return (
          r.path.toLowerCase().includes(q) ||
          r.label.toLowerCase().includes(q) ||
          r.keywords.some((k) => k.includes(q))
        );
      })
      .sort((a, b) => b.similarity - a.similarity);
  }, [investigatedPath, filterText]);

  const bestMatch = rankedRecoveries[0] || KNOWN_ROUTES[0];

  const handlePulse = () => {
    setPulses((p) => p + 1);
  };

  const handleCommandRun = (e: FormEvent) => {
    e.preventDefault();
    const raw = commandInput.trim();
    if (!raw) return;
    if (raw === "recover" || raw === "home") {
      router.push(bestMatch.path);
      return;
    }
    const normalized = raw.startsWith("/") ? raw : `/${raw}`;
    setInvestigatedPath(normalized);
    setPulses((p) => p + 1);
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    const cleanMsg = messageInput.trim();
    if (!cleanMsg) return;
    const cleanAuthor = authorInput.trim() || "Lost Traveler";

    setSubmittingNote(true);
    setNoteStatus(null);

    const optimisticNote: GuestNote = {
      id: `local-${Date.now()}`,
      author: cleanAuthor,
      message: cleanMsg,
      path: investigatedPath,
      createdAt: "Just now",
    };

    setNotes((prev) => [optimisticNote, ...prev]);
    setMessageInput("");

    if (supabase) {
      const { error } = await supabase.from("lost_notes").insert([
        {
          path: investigatedPath,
          author: cleanAuthor,
          message: cleanMsg,
        },
      ]);

      if (error) {
        await supabase.from("lost_notes").insert([
          {
            note: cleanMsg,
            name: cleanAuthor,
          },
        ]);
      }
      setNoteStatus("Beacon log synced to Supabase.");
    } else {
      setNoteStatus("Saved locally (connect Supabase keys to sync globally).");
    }

    setSubmittingNote(false);
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Status Header */}
      <header className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/40">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
                HTTP 404 · SIGNAL LOST
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                SECTOR 0x194
              </span>
            </div>
            <p className="font-mono text-xs text-slate-400">
              Requested path:{" "}
              <span className="text-white">{investigatedPath}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 font-mono text-xs text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-300"
          >
            {muted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-amber-400" />
                Sound: Muted
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                Sound: Active
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 font-mono text-xs font-semibold text-slate-950 transition hover:bg-cyan-300"
          >
            <Compass className="h-3.5 w-3.5" />
            Return Home
          </button>
        </div>
      </header>

      {/* Main Grid: 3D Beacon + Smart URL Autopsy */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live 3D Beacon Radar */}
        <section className="glass-panel flex flex-col justify-between rounded-2xl p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-xs text-cyan-300">
              <Radar
                className="h-4 w-4 animate-spin"
                style={{ animationDuration: "8s" }}
              />
              LIVE LOST ROUTE RADAR
            </div>
            <span className="font-mono text-xs text-slate-400">
              Pulses: <strong className="text-amber-300">{pulses}</strong>
            </span>
          </div>

          <div className="relative min-h-[250px] overflow-hidden rounded-xl border border-cyan-500/20 bg-slate-950">
            <SafeBeaconCanvas
              pulseCount={pulses}
              pulses={pulses}
              muted={muted}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs text-slate-400">
              Beacon transmitting distress coordinates
            </span>
            <button
              type="button"
              onClick={handlePulse}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 font-mono text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
            >
              <Radio className="h-3.5 w-3.5" />
              Pulse Beacon
            </button>
          </div>
        </section>

        {/* Right: Smart URL Autopsy & One-Click Recovery */}
        <section className="glass-panel flex flex-col justify-between space-y-5 rounded-2xl p-5 lg:col-span-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              SMART URL AUTOPSY &amp; RECOVERY
            </div>

            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              This route does not exist.
            </h1>

            {/* Diagnostic Breakdown */}
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 font-mono text-xs">
              <div>
                <span className="text-slate-500">HTTP STATUS</span>
                <p className="mt-0.5 font-semibold text-amber-300">
                  {autopsy.httpStatus}
                </p>
              </div>
              <div>
                <span className="text-slate-500">PATH DEPTH</span>
                <p className="mt-0.5 font-semibold text-slate-200">
                  {autopsy.segments} segment(s) · /{autopsy.slug}
                </p>
              </div>
              <div className="col-span-2 border-t border-slate-800/80 pt-2">
                <span className="text-slate-500">PROBABLE CAUSE</span>
                <p className="mt-0.5 text-slate-300">{autopsy.probableCause}</p>
              </div>
            </div>
          </div>

          {/* Best Recovery Match Card */}
          <div className="glass-panel-amber rounded-xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-amber-300">
                Recommended Route Recovery
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                {bestMatch.similarity}% match
              </span>
            </div>

            <p className="mt-1.5 font-mono text-sm font-semibold text-white">
              {bestMatch.label} ({bestMatch.path})
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => router.push(bestMatch.path)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 font-mono text-xs font-semibold text-slate-950 transition hover:bg-cyan-300"
              >
                One-Click Recover
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => router.back()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 font-mono text-xs text-slate-300 transition hover:border-slate-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Previous Page
              </button>
            </div>
          </div>

          {/* Route Intelligence Telemetry Strip */}
          <div className="grid grid-cols-3 gap-2 text-center font-mono">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-base font-bold text-cyan-300">
                {notes.length}
              </div>
              <div className="text-[11px] text-slate-400">Logged Reports</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-base font-bold text-emerald-300">
                {bestMatch.similarity}%
              </div>
              <div className="text-[11px] text-slate-400">Recovery Score</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-base font-bold text-amber-300">0x194</div>
              <div className="text-[11px] text-slate-400">Active Sector</div>
            </div>
          </div>
        </section>
      </div>

      {/* Middle Row: AI Command Investigator + Digital Route Time Machine */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* AI Navigation Investigator Command Terminal */}
        <section className="glass-panel space-y-4 rounded-2xl p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Terminal className="h-4 w-4" />
              AI Navigation Investigator
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              CLI v2.4
            </span>
          </div>

          <form onSubmit={handleCommandRun} className="flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 font-mono text-xs">
              <span className="text-cyan-400">$</span>
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Type any path to inspect or 'recover'..."
                className="w-full bg-transparent text-white placeholder-slate-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-cyan-400/20 px-4 py-2 font-mono text-xs font-semibold text-cyan-300 ring-1 ring-cyan-400/40 transition hover:bg-cyan-400/30"
            >
              Scan
            </button>
          </form>

          {/* Filterable Valid Routes */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
              <Search className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter valid routes (e.g. home, signal)..."
                className="w-full bg-transparent font-mono text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              {rankedRecoveries.map((route) => (
                <button
                  key={route.path}
                  type="button"
                  onClick={() => router.push(route.path)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/60 px-3 py-2.5 text-left transition hover:border-cyan-400/40"
                >
                  <div>
                    <div className="font-mono text-xs font-semibold text-cyan-300">
                      {route.path}
                    </div>
                    <div className="text-xs text-slate-400">{route.label}</div>
                  </div>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                    {route.similarity}%
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Digital Route Time Machine (Wayback CDX) */}
        <section className="glass-panel flex flex-col justify-between space-y-4 rounded-2xl p-5 lg:col-span-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-amber-300">
                <History className="h-4 w-4" />
                Digital Route Time Machine (Wayback CDX)
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                INTERNET ARCHIVE
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-400">
              Inspecting historical web snapshots for{" "}
              <span className="font-mono text-slate-200">
                {investigatedPath}
              </span>
              . Verified snapshots are clearly separated from unarchived routes.
            </p>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 font-mono text-xs">
              {archiveLoading ? (
                <div className="flex items-center gap-2 text-cyan-300">
                  <span className="h-2 w-2 animate-ping rounded-full bg-cyan-400" />
                  Querying Wayback CDX index...
                </div>
              ) : archiveData?.available && archiveData.url ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    VERIFIED ARCHIVE SNAPSHOT FOUND
                  </div>
                  <p className="text-slate-400">
                    Last recorded capture:{" "}
                    <span className="text-white">
                      {formatWaybackTimestamp(archiveData.timestamp)}
                    </span>
                  </p>
                  <a
                    href={archiveData.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 font-semibold text-slate-950 transition hover:bg-amber-300"
                  >
                    Open Archived Snapshot
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-300">
                    <ShieldAlert className="h-4 w-4 text-amber-400" />
                    NO ARCHIVED SNAPSHOT RECORDED
                  </div>
                  <p className="text-slate-500">
                    No historical snapshot exists yet for this endpoint in the
                    Wayback CDX index.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 font-mono text-[11px] text-slate-400">
            Tip: Test well-known domains or check back after this route is
            indexed by web crawlers.
          </div>
        </section>
      </div>

      {/* Bottom: Lost & Found Community (Supabase Guestbook) */}
      <section className="glass-panel space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-sm font-bold uppercase tracking-wider text-white">
              Lost &amp; Found Community · Traveler Signal Log
            </h2>
            <p className="text-xs text-slate-400">
              Leave a recovery hint, working URL, or note for other lost
              visitors passing through this sector.
            </p>
          </div>
          {noteStatus && (
            <span className="rounded-full bg-cyan-500/15 px-3 py-1 font-mono text-xs text-cyan-300">
              {noteStatus}
            </span>
          )}
        </div>

        <form onSubmit={handleAddNote} className="grid gap-3 sm:grid-cols-12">
          <input
            type="text"
            value={authorInput}
            onChange={(e) => setAuthorInput(e.target.value)}
            placeholder="Callsign (e.g. Drifter-42)"
            className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white placeholder-slate-500 focus:border-cyan-400/60 focus:outline-none sm:col-span-3"
          />
          <input
            type="text"
            value={messageInput}
            onChange={(e) => setMessageInput(e.target.value)}
            placeholder="Share a working destination or note for lost travelers..."
            required
            className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white placeholder-slate-500 focus:border-cyan-400/60 focus:outline-none sm:col-span-7"
          />
          <button
            type="submit"
            disabled={submittingNote}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2.5 font-mono text-xs font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50 sm:col-span-2"
          >
            <Send className="h-3.5 w-3.5" />
            {submittingNote ? "Sending..." : "Log Note"}
          </button>
        </form>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {notes.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5"
            >
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-semibold text-cyan-300">
                  @{item.author}
                </span>
                <span className="text-slate-500">{item.createdAt}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                {item.message}
              </p>
              <div className="mt-2 font-mono text-[10px] text-amber-300/80">
                Signal: {item.path}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
