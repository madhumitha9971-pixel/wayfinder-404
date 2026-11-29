"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Terminal } from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const [resourceInput, setResourceInput] = useState("/lost-signal-demo");

  const handleRunInvestigation = (e: FormEvent) => {
    e.preventDefault();
    const raw = resourceInput.trim() || "/lost-signal-demo";

    // External URLs open in the Investigation Lab workspace
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      router.push(`/investigate?target=${encodeURIComponent(raw)}`);
      return;
    }

    // Internal paths trigger the live HTTP 404 Signal Forensics Lab
    const normalized = raw.startsWith("/") ? raw : `/${raw}`;
    router.push(normalized);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col justify-between px-5 py-8 sm:px-8">
      {/* Minimal Top Bar */}
      <header className="flex items-center justify-between border-b border-[#1F2430] pb-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm font-semibold tracking-widest text-white">
            WAYFINDER
          </span>
          <span className="hidden text-xs text-zinc-600 sm:inline">/</span>
          <span className="hidden font-mono text-xs text-zinc-400 sm:inline">
            SIGNAL FORENSICS LAB
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-[#1F2430] bg-[#11141A] px-3 py-1 font-mono text-[11px] text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
          MONITORING ACTIVE
        </div>
      </header>

      {/* Single Focused Investigation Hero */}
      <main className="my-14 space-y-10">
        <div className="space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-blue-400">
            WEB RESOURCE INTELLIGENCE / INVESTIGATION LAB
          </p>

          <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Every missing page leaves a trace.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-zinc-400">
            Investigate broken routes. Discover hidden connections. Recover lost
            destinations with evidence-backed URL forensics.
          </p>
        </div>

        {/* Primary Investigation Input */}
        <div className="space-y-3">
          <label
            htmlFor="resource-input"
            className="block font-mono text-[11px] uppercase tracking-wider text-zinc-400"
          >
            Enter a resource to investigate
          </label>

          <form
            onSubmit={handleRunInvestigation}
            className="flex flex-col gap-2.5 rounded-xl border border-[#1F2430] bg-[#11141A] p-2 sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2.5 px-3 py-2">
              <Terminal className="h-4 w-4 shrink-0 text-zinc-500" />
              <input
                id="resource-input"
                type="text"
                value={resourceInput}
                onChange={(e) => setResourceInput(e.target.value)}
                placeholder="https://example.com/missing-page or /products/old-model"
                className="w-full bg-transparent font-mono text-sm text-white placeholder-zinc-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
            >
              Run investigation
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Subtle Demo Triggers */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 font-mono text-xs text-zinc-500">
            <span>Demo scenarios · No account required:</span>
            <button
              type="button"
              onClick={() => router.push("/lost-signal-demo")}
              className="text-zinc-300 underline decoration-zinc-700 underline-offset-4 transition hover:text-blue-400"
            >
              /lost-signal-demo (404)
            </button>
            <button
              type="button"
              onClick={() =>
                router.push(
                  `/investigate?target=${encodeURIComponent(
                    "https://example.com/products/old-model"
                  )}`
                )
              }
              className="text-zinc-300 underline decoration-zinc-700 underline-offset-4 transition hover:text-blue-400"
            >
              Case #WF-2048
            </button>
          </div>
        </div>

        {/* Clean 3-Step Workflow */}
        <div className="grid grid-cols-1 gap-4 border-t border-[#1F2430] pt-8 sm:grid-cols-3">
          <div className="space-y-1">
            <span className="font-mono text-xs text-blue-400">01</span>
            <h2 className="text-sm font-medium text-white">Detect</h2>
            <p className="text-xs leading-relaxed text-zinc-500">
              Capture live HTTP status, redirect chains, and response latency.
            </p>
          </div>

          <div className="space-y-1">
            <span className="font-mono text-xs text-blue-400">02</span>
            <h2 className="text-sm font-medium text-white">Investigate</h2>
            <p className="text-xs leading-relaxed text-zinc-500">
              Reconstruct Route DNA, inspect slug anomalies, and check archives.
            </p>
          </div>

          <div className="space-y-1">
            <span className="font-mono text-xs text-amber-400">03</span>
            <h2 className="text-sm font-medium text-white">Recover</h2>
            <p className="text-xs leading-relaxed text-zinc-500">
              Verify candidate destinations and export an evidence report.
            </p>
          </div>
        </div>
      </main>

      {/* Clean Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1F2430] pt-5 font-mono text-[11px] text-zinc-500">
        <span>WAYFINDER · SIGNAL FORENSICS LAB</span>
        <span>HTTP 404 TELEMETRY &amp; ARCHIVE RECOVERY</span>
      </footer>
    </div>
  );
}
