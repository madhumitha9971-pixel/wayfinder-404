"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Radar,
  Terminal,
  History,
  Activity,
  ArrowRight,
  Compass,
  ShieldAlert,
  Sparkles,
  Globe,
  Ghost,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";

interface ProbeResult {
  target: string;
  status: number;
  statusLabel: string;
  latencyMs: number;
  redirectTo: string | null;
  isGhostRoute: boolean;
  archiveUrl: string | null;
  archiveDate: string | null;
  error?: string;
}

const SAMPLE_SIGNALS = [
  { path: "/lost-signal-demo", label: "404 Beacon Probe" },
  { path: "/products/old-catalog", label: "Deprecated Route" },
  { path: "https://example.com/nonexistent-page-404", label: "External 404 Test" },
];

export default function HomePage() {
  const router = useRouter();
  const [queryPath, setQueryPath] = useState("/lost-signal-demo");
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);

  const handleOpen404 = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = queryPath.trim() || "/lost-signal-demo";
    if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
      handleRunProbe();
      return;
    }
    const normalized = cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
    router.push(normalized);
  };

  const handleRunProbe = async (overrideTarget?: string) => {
    const target = (overrideTarget ?? queryPath).trim() || "/lost-signal-demo";
    setProbing(true);
    setProbeResult(null);
    try {
      const res = await fetch(
        `/api/probe?target=${encodeURIComponent(target)}`
      );
      const data = await res.json();
      setProbeResult(data);
    } catch {
      setProbeResult({
        target,
        status: 500,
        statusLabel: "PROBE FAILED",
        latencyMs: 0,
        redirectTo: null,
        isGhostRoute: false,
        archiveUrl: null,
        archiveDate: null,
        error: "Unable to reach diagnostic probe endpoint.",
      });
    } finally {
      setProbing(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Telemetry Bar */}
      <header className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-400/40">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <span className="font-mono text-sm font-bold tracking-wider text-white">
              WAYFINDER
            </span>
            <p className="font-mono text-[11px] uppercase tracking-widest text-cyan-400/80">
              Lost Route Intelligence · Sector 0x194
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-300">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          SYSTEM ONLINE
        </div>
      </header>

      {/* Hero Investigation Terminal */}
      <section className="my-10 space-y-6">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 font-mono text-xs text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            HTTP 404 AUTOPSY &amp; GHOST ROUTE RADAR
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Lost a route?{" "}
            <span className="bg-gradient-to-r from-cyan-300 via-cyan-400 to-amber-300 bg-clip-text text-transparent">
              Investigate where the signal disappeared.
            </span>
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Enter a broken path or full URL to trigger a real HTTP 404 beacon,
            run a live latency &amp; Ghost Route scan, inspect Wayback snapshots,
            and log recovery coordinates for other lost travelers.
          </p>
        </div>

        {/* Dual Action Investigation Bar */}
        <form
          onSubmit={handleOpen404}
          className="glass-panel flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-2.5 rounded-xl bg-slate-950/80 px-3.5 py-3 ring-1 ring-slate-800 focus-within:ring-cyan-400/60">
            <Terminal className="h-4 w-4 shrink-0 text-cyan-400" />
            <input
              type="text"
              value={queryPath}
              onChange={(e) => setQueryPath(e.target.value)}
              placeholder="Enter /missing-path or https://..."
              aria-label="Missing URL path or address"
              className="w-full bg-transparent font-mono text-sm text-white placeholder-slate-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={probing}
              onClick={() => handleRunProbe()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 font-mono text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50 sm:flex-initial"
            >
              <Globe className="h-4 w-4" />
              {probing ? "Probing..." : "Live Health Probe"}
            </button>

            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 font-mono text-xs font-semibold text-slate-950 transition hover:bg-cyan-300 sm:flex-initial"
            >
              Trigger 404 Beacon
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Live Probe Telemetry Output */}
        {probeResult && (
          <div className="glass-panel-amber space-y-3 rounded-2xl p-4 font-mono text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <span className="font-semibold text-amber-300">
                DIAGNOSTIC TELEMETRY · {probeResult.statusLabel}
              </span>
              <span className="rounded bg-slate-900 px-2.5 py-0.5 text-cyan-300">
                HTTP {probeResult.status} · {probeResult.latencyMs}ms
              </span>
            </div>

            {probeResult.error ? (
              <p className="text-rose-300">{probeResult.error}</p>
            ) : (
              <div className="space-y-2 text-slate-300">
                <p className="break-all">
                  <span className="text-slate-500">Target:</span>{" "}
                  {probeResult.target}
                </p>

                {probeResult.redirectTo && (
                  <p className="text-cyan-300">
                    <span className="text-slate-500">Redirect Location:</span>{" "}
                    {probeResult.redirectTo}
                  </p>
                )}

                {probeResult.status === 404 && (
                  <div className="mt-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                    {probeResult.isGhostRoute && probeResult.archiveUrl ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-amber-300">
                          <Ghost className="h-4 w-4" />
                          <span>
                            GHOST ROUTE DETECTED — Previously archived on{" "}
                            {probeResult.archiveDate ?? "Wayback"}
                          </span>
                        </div>
                        <a
                          href={probeResult.archiveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-300"
                        >
                          Recover Ghost Snapshot
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-400">
                        <CheckCircle2 className="h-4 w-4 text-cyan-400" />
                        <span>
                          UNCHARTED SIGNAL — No prior Wayback snapshot found for
                          this 404 path.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Quick Trigger Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-slate-400">
            Quick test signals:
          </span>
          {SAMPLE_SIGNALS.map((sig) => (
            <button
              key={sig.path}
              type="button"
              onClick={() => {
                setQueryPath(sig.path);
                if (sig.path.startsWith("http")) {
                  handleRunProbe(sig.path);
                } else {
                  router.push(sig.path);
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-300"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              {sig.label}
            </button>
          ))}
        </div>

        {/* 4 Core Intelligence Modules */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
              <Radar className="h-5 w-5" />
            </div>
            <h2 className="font-mono text-sm font-semibold text-white">
              Live 3D Radar
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Interactive Three.js distress beacon with synthesized pulse audio.
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Ghost className="h-5 w-5" />
            </div>
            <h2 className="font-mono text-sm font-semibold text-white">
              Ghost Route Scan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Detects vanished URLs by pairing live HTTP checks with Wayback CDX.
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
              <History className="h-5 w-5" />
            </div>
            <h2 className="font-mono text-sm font-semibold text-white">
              URL Autopsy CLI
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Diagnoses slug anomalies, similarity scores, and one-click recovery.
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Activity className="h-5 w-5" />
            </div>
            <h2 className="font-mono text-sm font-semibold text-white">
              Lost &amp; Found Log
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Supabase-backed traveler log for sharing working recovery links.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 pt-4 text-center font-mono text-xs text-slate-500">
        WAYFINDER 404 · AUTONOMOUS ROUTE RECOVERY BEACON
      </footer>
    </main>
  );
}
