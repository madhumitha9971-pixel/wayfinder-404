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
} from "lucide-react";

const SAMPLE_SIGNALS = [
  { path: "/lost-signal-demo", status: "404 · Missing", tag: "Beacon Test" },
  { path: "/products/old-catalog", status: "404 · Missing", tag: "Deprecated" },
  { path: "/docs/api-v1", status: "404 · Missing", tag: "Moved Route" },
];

export default function HomePage() {
  const router = useRouter();
  const [queryPath, setQueryPath] = useState("/lost-signal-demo");

  const handleInvestigate = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = queryPath.trim() || "/lost-signal-demo";
    const normalized = cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
    router.push(normalized);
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
      <section className="my-10 space-y-8">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 font-mono text-xs text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            HTTP 404 AUTOPSY &amp; ROUTE RECOVERY ENGINE
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Lost a route?{" "}
            <span className="bg-gradient-to-r from-cyan-300 via-cyan-400 to-amber-300 bg-clip-text text-transparent">
              Investigate where the signal disappeared.
            </span>
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Enter any broken or mistyped path to trigger a live HTTP 404 beacon,
            run a URL structure autopsy, query the Wayback Machine archive, and
            log recovery coordinates for other lost travelers.
          </p>
        </div>

        {/* URL Investigation Input */}
        <form
          onSubmit={handleInvestigate}
          className="glass-panel flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-2.5 rounded-xl bg-slate-950/80 px-3.5 py-3 ring-1 ring-slate-800 focus-within:ring-cyan-400/60">
            <Terminal className="h-4 w-4 shrink-0 text-cyan-400" />
            <input
              type="text"
              value={queryPath}
              onChange={(e) => setQueryPath(e.target.value)}
              placeholder="Enter a missing URL path (e.g. /products/old)..."
              aria-label="Missing URL path"
              className="w-full bg-transparent font-mono text-sm text-white placeholder-slate-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 font-mono text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 active:scale-[0.99]"
          >
            Investigate Route
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {/* Quick Trigger Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-slate-400">
            Quick 404 probes:
          </span>
          {SAMPLE_SIGNALS.map((sig) => (
            <button
              key={sig.path}
              type="button"
              onClick={() => router.push(sig.path)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-300"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              {sig.path}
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
              Live Radar
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              3D WebGL signal beacon tracking active 404 anomalies in real time.
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Terminal className="h-5 w-5" />
            </div>
            <h2 className="font-mono text-sm font-semibold text-white">
              AI Investigator
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Command-line URL autopsy with similarity scoring and one-click recovery.
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
              <History className="h-5 w-5" />
            </div>
            <h2 className="font-mono text-sm font-semibold text-white">
              Route Archive
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Queries Wayback Machine CDX snapshots for vanished destinations.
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
              Supabase-backed traveler notes and community recovery hints.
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
