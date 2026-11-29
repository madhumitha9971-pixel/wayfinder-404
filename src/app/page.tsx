"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Globe, Terminal } from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const [target, setTarget] = useState("/lost-signal-demo");

  const handleLaunch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const clean = target.trim() || "/lost-signal-demo";
    if (clean.startsWith("http://") || clean.startsWith("https://")) {
      router.push(`/investigate?target=${encodeURIComponent(clean)}`);
      return;
    }
    router.push(clean.startsWith("/") ? clean : `/${clean}`);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col justify-between px-5 py-8 sm:px-8">
      <header className="flex items-center justify-between border-b border-[#1E2430] pb-5">
        <div className="flex items-center gap-2.5">
          <Globe className="h-4 w-4 text-cyan-400" />
          <span className="font-mono text-xs font-semibold tracking-widest text-white">
            WAYFINDER
          </span>
          <span className="hidden font-mono text-xs text-zinc-500 sm:inline">
            — 3D DIGITAL LOST-WORLD INTELLIGENCE
          </span>
        </div>

        <span className="inline-flex items-center gap-2 rounded-full border border-[#1E2430] bg-[#0E121A] px-3 py-1 font-mono text-[11px] text-cyan-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
          3D RADAR ONLINE
        </span>
      </header>

      <main className="my-14 space-y-8">
        <div className="space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">
            WEBGL ROUTE TELEMETRY &amp; SIGNAL RECONSTRUCTION
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Every missing page leaves a trace.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-zinc-400">
            Launch the interactive 3D network globe to trace broken HTTP 404
            signals, inspect Route DNA connections, and recover vanished
            destinations.
          </p>
        </div>

        <form
          onSubmit={handleLaunch}
          className="flex flex-col gap-2.5 rounded-xl border border-[#1E2430] bg-[#0E121A] p-2 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-2.5 px-3 py-2">
            <Terminal className="h-4 w-4 shrink-0 text-cyan-400" />
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="/lost-signal-demo or https://example.com/missing"
              aria-label="Resource URL or path to investigate"
              className="w-full bg-transparent font-mono text-sm text-white placeholder-zinc-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-400 px-5 py-2.5 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-cyan-300"
          >
            Launch 3D Lab
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-4 font-mono text-xs text-zinc-500">
          <span>Quick probes:</span>
          <button
            type="button"
            onClick={() => router.push("/lost-signal-demo")}
            className="text-cyan-300 underline decoration-cyan-500/40 underline-offset-4 hover:text-cyan-200"
          >
            /lost-signal-demo (3D 404 Lab)
          </button>
          <button
            type="button"
            onClick={() => router.push("/archive/missing-resource")}
            className="text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-white"
          >
            /archive/missing-resource
          </button>
        </div>
      </main>

      <footer className="border-t border-[#1E2430] pt-5 font-mono text-[11px] text-zinc-500">
        WAYFINDER · THREE.JS WEBGL ROUTE INTELLIGENCE
      </footer>
    </div>
  );
}
